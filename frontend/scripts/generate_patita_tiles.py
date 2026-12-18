#!/usr/bin/env python3
"""Generate hierarchical Cesium 3D Tiles for the bundled Patia dataset.

This script is offline and uses only the Python standard library. It validates
the existing source snapshots, removes duplicate building IDs, and emits
tile-local batched 3D Mesh (B3DM) content with stable feature metadata.
"""

from __future__ import annotations

import json
import math
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src" / "data"
OUT = ROOT / "public" / "tiles" / "patia"
EARTH_RADIUS = 6378137.0
GRID_DEGREES = 0.0045


def height(properties: dict) -> tuple[float, int | None, str]:
    raw_levels = str(properties.get("building:levels", "")).strip()
    floors = int(raw_levels) if raw_levels.isdigit() and 0 < int(raw_levels) < 200 else None
    raw_height = str(properties.get("height", "")).strip()
    match = __import__("re").match(r"^(\d+(?:\.\d+)?)\s*(m|metres?|meters?|ft|feet|foot|')?$", raw_height, __import__("re").I)
    metres = None
    if match:
        value = float(match.group(1))
        if match.group(2) and match.group(2).lower() in ("ft", "feet", "foot", "'"):
            value *= 0.3048
        if value <= 1000:
            metres = value
    if metres is not None:
        return metres, floors, "Mapped OSM height"
    if floors:
        return floors * 3.0, floors, "Estimated · 3 m per floor"
    defaults = {
        "house": 6.0,
        "residential": 9.0,
        "apartments": 15.0,
        "commercial": 12.0,
        "office": 18.0,
        "hospital": 15.0,
        "school": 9.0,
        "industrial": 8.0,
        "warehouse": 8.0,
    }
    category = str(properties.get("building", ""))
    if category in defaults:
        return defaults[category], floors, "Estimated · category"
    return 9.0, floors, "Estimated · fallback"


def valid_ring(ring: list[list[float]]) -> bool:
    if len(ring) < 4 or ring[0] != ring[-1]:
        return False
    area = sum(ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1] for i in range(len(ring) - 1))
    return abs(area) > 1e-12


def parse_buildings() -> list[dict]:
    source = json.loads((DATA / "patia.json").read_text(encoding="utf-8"))
    seen: set[str] = set()
    buildings: list[dict] = []
    for feature in source.get("features", []):
        feature_id = str(feature.get("id", ""))
        properties = feature.get("properties", {})
        geometry = feature.get("geometry", {})
        if feature_id in seen or properties.get("building") == "no":
            continue
        if geometry.get("type") == "Polygon":
            parts = [geometry["coordinates"]]
        elif geometry.get("type") == "MultiPolygon":
            parts = geometry["coordinates"]
        else:
            continue
        if not isinstance(parts, list) or not parts:
            continue
        if not all(part and all(valid_ring(ring) for ring in part) for part in parts):
            continue
        ring = parts[0][0]
        if not ring:
            continue
        lons = [point[0] for part in parts for ring in part for point in ring]
        lats = [point[1] for part in parts for ring in part for point in ring]
        if not lons or not all(-180 <= lon <= 180 and -90 <= lat <= 90 for lon, lat in zip(lons, lats)):
            continue
        metres, floors, source_name = height(properties)
        seen.add(feature_id)
        buildings.append({
            "id": feature_id,
            "name": str(properties.get("name", "Unnamed building")).strip() or "Unnamed building",
            "kind": str(properties.get("building", "unclassified")),
            "parts": parts,
            "lon": sum(lons) / len(lons),
            "lat": sum(lats) / len(lats),
            "height": metres,
            "floors": floors,
            "heightSource": source_name,
        })
    return buildings


def ecef(lon: float, lat: float, height: float = 0.0) -> tuple[float, float, float]:
    lon, lat = math.radians(lon), math.radians(lat)
    coslat = math.cos(lat)
    return (
        (EARTH_RADIUS + height) * coslat * math.cos(lon),
        (EARTH_RADIUS + height) * coslat * math.sin(lon),
        (EARTH_RADIUS + height) * math.sin(lat),
    )


def enu_transform(lon: float, lat: float) -> tuple[list[tuple[float, float, float]], tuple[float, float, float]]:
    lon, lat = math.radians(lon), math.radians(lat)
    east = (-math.sin(lon), math.cos(lon), 0.0)
    north = (-math.sin(lat) * math.cos(lon), -math.sin(lat) * math.sin(lon), math.cos(lat))
    up = (math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat))
    return [east, north, up], ecef(math.degrees(lon), math.degrees(lat))


def local_xyz(lon: float, lat: float, lon0: float, lat0: float, height: float) -> tuple[float, float, float]:
    axes, origin = enu_transform(lon0, lat0)
    p = ecef(lon, lat, height)
    delta = (p[0] - origin[0], p[1] - origin[1], p[2] - origin[2])
    return (
        sum(delta[i] * axes[0][i] for i in range(3)),
        sum(delta[i] * axes[1][i] for i in range(3)),
        sum(delta[i] * axes[2][i] for i in range(3)),
    )


def pad4(data: bytes, fill: int = 0) -> bytes:
    return data + bytes((-len(data)) % 4)


def pad_json(data: bytes) -> bytes:
    return data + b" " * ((-len(data)) % 4)


def make_b3dm(buildings: list[dict], lon0: float, lat0: float) -> bytes:
    positions: list[float] = []
    normals: list[float] = []
    batch_ids: list[int] = []
    for batch_id, building in enumerate(buildings):
        for part in building["parts"]:
            outer = part[0]
            if len(outer) < 4:
                continue
            ring = outer[:-1]
            if len(ring) < 3:
                continue
            base = [local_xyz(lon, lat, lon0, lat0, 0.0) for lon, lat in ring]
            top = [local_xyz(lon, lat, lon0, lat0, building["height"]) for lon, lat in ring]
            # Top fan. The regular Patia polygons are simple enough for a fan,
            # and invalid rings are rejected by parse_buildings().
            for i in range(1, len(top) - 1):
                for point in (top[0], top[i], top[i + 1]):
                    positions.extend(point)
                    normals.extend((0.0, 0.0, 1.0))
                    batch_ids.append(batch_id)
            for i in range(len(ring)):
                j = (i + 1) % len(ring)
                a, b = base[i], base[j]
                c, d = top[j], top[i]
                for point in (a, b, c, a, c, d):
                    positions.extend(point)
                    ex = b[0] - a[0]
                    ey = b[1] - a[1]
                    length = math.hypot(ex, ey) or 1.0
                    normal = (-ey / length, ex / length, 0.0)
                    normals.extend(normal)
                    batch_ids.append(batch_id)
    position_bytes = struct.pack("<" + "f" * len(positions), *positions)
    normal_bytes = struct.pack("<" + "f" * len(normals), *normals)
    batch_bytes = struct.pack("<" + "H" * len(batch_ids), *batch_ids)
    bin_bytes = pad4(position_bytes) + pad4(normal_bytes) + pad4(batch_bytes)

    gltf = {
        "asset": {"version": "2.0", "generator": "Citybuilder Patia offline pipeline"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [{
            "attributes": {"POSITION": 0, "NORMAL": 1, "_BATCHID": 2},
            "mode": 4,
            "material": 0,
        }]}],
        "materials": [{"pbrMetallicRoughness": {
            "baseColorFactor": [0.72, 0.69, 0.63, 1.0],
            "metallicFactor": 0.0,
            "roughnessFactor": 0.86,
        }, "doubleSided": True}],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": len(positions) // 3, "type": "VEC3", "min": [min(positions[0::3]), min(positions[1::3]), min(positions[2::3])], "max": [max(positions[0::3]), max(positions[1::3]), max(positions[2::3])]},
            {"bufferView": 1, "componentType": 5126, "count": len(normals) // 3, "type": "VEC3"},
            {"bufferView": 2, "componentType": 5123, "count": len(batch_ids), "type": "SCALAR"},
        ],
        "bufferViews": [
            {"buffer": 0, "byteOffset": 0, "byteLength": len(position_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": len(pad4(position_bytes)), "byteLength": len(normal_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": len(pad4(position_bytes)) + len(pad4(normal_bytes)), "byteLength": len(batch_bytes), "target": 34962},
        ],
        "buffers": [{"byteLength": len(bin_bytes)}],
        "extras": {"source": "OpenStreetMap", "license": "ODbL 1.0"},
    }
    gltf_json = pad_json(json.dumps(gltf, separators=(",", ":")).encode("utf-8"))
    glb = struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(gltf_json) + 8 + len(bin_bytes))
    glb += struct.pack("<I4s", len(gltf_json), b"JSON") + gltf_json
    glb += struct.pack("<I4s", len(bin_bytes), b"BIN\0") + bin_bytes

    feature = pad_json(json.dumps({"BATCH_LENGTH": len(buildings)}, separators=(",", ":")).encode("utf-8"))
    batch_table = pad_json(json.dumps({
        "id": [b["id"] for b in buildings],
        "name": [b["name"] for b in buildings],
        "kind": [b["kind"] for b in buildings],
        "height": [b["height"] for b in buildings],
        "floors": [b["floors"] if b["floors"] is not None else None for b in buildings],
        "heightSource": [b["heightSource"] for b in buildings],
    }, separators=(",", ":")).encode("utf-8"))
    byte_length = 28 + len(feature) + len(batch_table) + len(glb)
    header = struct.pack("<4sIIIIII", b"b3dm", 1, byte_length, len(feature), 0, len(batch_table), 0)
    return header + feature + batch_table + glb


def matrix(lon: float, lat: float) -> list[float]:
    origin = ecef(lon, lat)
    lon, lat = math.radians(lon), math.radians(lat)
    east = (-math.sin(lon), math.cos(lon), 0.0)
    north = (-math.sin(lat) * math.cos(lon), -math.sin(lat) * math.sin(lon), math.cos(lat))
    up = (math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat))
    return [
        east[0], east[1], east[2], 0.0,
        north[0], north[1], north[2], 0.0,
        up[0], up[1], up[2], 0.0,
        origin[0], origin[1], origin[2], 1.0,
    ]


def region(buildings: list[dict]) -> list[float]:
    west = min(b["lon"] for b in buildings)
    east = max(b["lon"] for b in buildings)
    south = min(b["lat"] for b in buildings)
    north = max(b["lat"] for b in buildings)
    height = max((b["height"] for b in buildings), default=9.0)
    return [math.radians(west), math.radians(south), math.radians(east), math.radians(north), 0.0, height]


def main() -> int:
    buildings = parse_buildings()
    if not buildings:
        print("No valid Patia building footprints found", file=sys.stderr)
        return 1
    OUT.mkdir(parents=True, exist_ok=True)
    grid: dict[tuple[int, int], list[dict]] = {}
    for building in buildings:
        key = (math.floor(building["lon"] / GRID_DEGREES), math.floor(building["lat"] / GRID_DEGREES))
        grid.setdefault(key, []).append(building)

    tiles = []
    for (gx, gy), group in sorted(grid.items()):
        lon0 = (gx + 0.5) * GRID_DEGREES
        lat0 = (gy + 0.5) * GRID_DEGREES
        name = f"{gx}_{gy}"
        content = OUT / f"{name}.b3dm"
        content.write_bytes(make_b3dm(group, lon0, lat0))
        bounds = region(group)
        tiles.append({
            "boundingVolume": {"region": bounds},
            "geometricError": 24,
            "content": {"uri": content.name},
            "transform": matrix(lon0, lat0),
        })

    west = math.radians(min(b["lon"] for b in buildings))
    south = math.radians(min(b["lat"] for b in buildings))
    east = math.radians(max(b["lon"] for b in buildings))
    north = math.radians(max(b["lat"] for b in buildings))
    tileset = {
        "asset": {
            "version": "1.1",
            "tilesetVersion": "1",
            "extras": {
                "name": "Patia 3D building tiles",
                "source": "OpenStreetMap",
                "license": "ODbL 1.0",
                "attribution": "© OpenStreetMap contributors",
            },
        },
        "geometricError": 120,
        "root": {
            "boundingVolume": {"region": [west, south, east, north, 0.0, max(b["height"] for b in buildings)]},
            "geometricError": 120,
            "refine": "REPLACE",
            "children": tiles,
        },
    }
    (OUT / "tileset.json").write_text(json.dumps(tileset, indent=2), encoding="utf-8")
    metadata = {
        "source": "OpenStreetMap",
        "license": "ODbL 1.0",
        "attribution": "© OpenStreetMap contributors",
        "featureCount": len(buildings),
        "tileCount": len(tiles),
        "tileSizeDegrees": GRID_DEGREES,
    }
    (OUT / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"Generated {len(tiles)} tiles containing {len(buildings)} features")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

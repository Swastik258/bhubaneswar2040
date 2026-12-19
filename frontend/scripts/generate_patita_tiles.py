#!/usr/bin/env python3
"""Generate hierarchical Cesium 3D Tiles for the bundled Patia dataset.

This script is offline and uses Python, Node and the installed Cesium triangulator. It validates
the existing source snapshots, removes duplicate building IDs, and emits
tile-local batched 3D Mesh (B3DM) content with stable feature metadata.
"""

from __future__ import annotations

import json
import math
import struct
import subprocess
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src" / "data"
OUT = ROOT / "public" / "tiles" / "patia"
WGS84_SEMI_MAJOR_AXIS = 6378137.0
WGS84_FLATTENING = 1 / 298.257223563
WGS84_ECCENTRICITY_SQUARED = WGS84_FLATTENING * (2 - WGS84_FLATTENING)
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
            "roof": str(properties.get("roof:material", "")),
            "parts": parts,
            "lon": sum(lons) / len(lons),
            "lat": sum(lats) / len(lats),
            "bounds": [min(lons), min(lats), max(lons), max(lats)],
            "height": metres,
            "floors": floors,
            "heightSource": source_name,
        })
    return buildings


def ecef(lon: float, lat: float, height: float = 0.0) -> tuple[float, float, float]:
    lon, lat = math.radians(lon), math.radians(lat)
    sin_lat = math.sin(lat)
    coslat = math.cos(lat)
    prime_vertical = WGS84_SEMI_MAJOR_AXIS / math.sqrt(1 - WGS84_ECCENTRICITY_SQUARED * sin_lat**2)
    return (
        (prime_vertical + height) * coslat * math.cos(lon),
        (prime_vertical + height) * coslat * math.sin(lon),
        (prime_vertical * (1 - WGS84_ECCENTRICITY_SQUARED) + height) * sin_lat,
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
        sum(delta[i] * axes[2][i] for i in range(3)),
        -sum(delta[i] * axes[1][i] for i in range(3)),
    )


def pad4(data: bytes, fill: int = 0) -> bytes:
    return data + bytes((-len(data)) % 4)


def pad_json(data: bytes) -> bytes:
    return data + b" " * ((-len(data)) % 4)


def png_chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)


def facade_png() -> bytes:
    width, height = 128, 256
    pixels = bytearray(width * height * 4)
    for y in range(height):
        for x in range(width):
            grain = ((x * 17 + y * 31 + x * y * 3) % 7) - 3
            pixels[(y * width + x) * 4:(y * width + x) * 4 + 4] = bytes(
                (max(0, min(255, 218 + grain)), max(0, min(255, 211 + grain)), max(0, min(255, 198 + grain)), 255)
            )

    def rect(x0: int, y0: int, x1: int, y1: int, color: tuple[int, int, int]) -> None:
        for y in range(2*y0, 2*y1):
            for x in range(2*x0, 2*x1):
                offset = (y * width + x) * 4
                pixels[offset:offset + 3] = bytes(color)

    for y0 in (0, 64):
        rect(0, y0, 64, y0 + 2, (160, 153, 142))
        rect(0, y0 + 61, 64, y0 + 64, (164, 157, 145))
        rect(0, y0, 2, y0 + 64, (180, 172, 158))
        rect(62, y0, 64, y0 + 64, (180, 172, 158))

    # Upper floors: recessed blue glazing, visible frames, lintels and sills.
    rect(11, 10, 53, 54, (105, 91, 77))
    rect(14, 12, 50, 50, (235, 226, 208))
    rect(17, 15, 47, 46, (62, 101, 121))
    rect(19, 17, 22, 44, (152, 187, 196))
    rect(31, 15, 33, 46, (218, 210, 192))
    rect(42, 17, 45, 44, (135, 170, 182))
    rect(12, 51, 52, 55, (249, 242, 222))
    rect(9, 7, 55, 11, (193, 176, 150))

    # Ground floor: a framed entrance with glazed side panels and a transom.
    rect(3, 73, 61, 126, (202, 189, 166))
    rect(7, 78, 23, 116, (64, 102, 119))
    rect(9, 80, 12, 113, (151, 185, 193))
    rect(41, 78, 57, 116, (64, 102, 119))
    rect(44, 80, 47, 113, (151, 185, 193))
    rect(24, 75, 40, 127, (119, 89, 63))
    rect(27, 79, 37, 127, (64, 77, 80))
    rect(29, 82, 31, 124, (179, 150, 112))
    rect(24, 72, 40, 77, (239, 226, 200))
    rect(4, 117, 60, 121, (235, 222, 195))

    # Transoms, a recessed sill and a slim pull on the door.
    rect(17, 22, 47, 24, (209, 212, 201))
    rect(14, 54, 50, 56, (140, 132, 118))
    rect(7, 89, 23, 90, (222, 216, 201))
    rect(41, 89, 57, 90, (222, 216, 201))
    rect(35, 99, 36, 109, (231, 208, 145))

    raw = b"".join(b"\0" + pixels[y * width * 4:(y + 1) * width * 4] for y in range(height))
    header = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", header) + png_chunk(b"IDAT", zlib.compress(raw, 9)) + png_chunk(b"IEND", b"")


WALL_COLORS = [
    ("#e4b692", "#ebe4d3", "#c7d7cc", "#b1cbda", "#f1d39c", "#cb907d", "#dfcfb4", "#e8dbcd"),
    ("#e6d8c1", "#e9e2ce", "#d6c6b2"),
    ("#849ba7", "#99acb6"),
    ("#cec6ba", "#ddd6ca"),
    ("#e1e6e6", "#dce0df"),
    ("#d8b891", "#c68e75", "#e2c9a4"),
    ("#98a3aa", "#adb2b6"),
]
KIND_ROWS = {
    "house": 1, "residential": 1, "detached": 1, "commercial": 2, "office": 2,
    "retail": 2, "apartments": 3, "hospital": 4, "school": 5, "university": 5,
    "college": 5, "industrial": 6, "warehouse": 6,
}


def building_color(building: dict) -> tuple[float, float, float]:
    seed = 0
    for char in building["id"]:
        seed = (seed * 31 + ord(char)) & 0xFFFFFFFF
    seed = (seed * 2654435761) & 0xFFFFFFFF
    row = KIND_ROWS.get(building["kind"], 0)
    color = WALL_COLORS[row][seed % len(WALL_COLORS[row])].lstrip("#")
    return tuple(int(color[i:i + 2], 16) / 255 for i in (0, 2, 4))


def triangulate(buildings: list[dict]) -> None:
    # Use the same locked earcut implementation as Cesium, in one offline batch.
    polygons = [[ring[:-1] for ring in part] for b in buildings for part in b["parts"]]
    result = subprocess.run(["node", str(ROOT / "scripts" / "roofs.mjs")],
                            input=json.dumps(polygons), text=True, capture_output=True, check=True)
    triangles = iter(json.loads(result.stdout))
    for building in buildings:
        building["triangles"] = [next(triangles) for _ in building["parts"]]


def make_b3dm(buildings: list[dict], lon0: float, lat0: float) -> bytes:
    wall_positions: list[float] = []
    wall_normals: list[float] = []
    wall_uvs: list[float] = []
    wall_colors: list[float] = []
    wall_batch_ids: list[int] = []
    roof_positions: list[float] = []
    roof_normals: list[float] = []
    roof_uvs: list[float] = []
    roof_colors: list[float] = []
    roof_batch_ids: list[int] = []
    for batch_id, building in enumerate(buildings):
        color = building_color(building)
        roof_base = (0.53, 0.54, 0.53) if building.get("roof", "").lower() in ("metal", "tin", "steel", "corrugated_metal", "zinc") else (0.77, 0.73, 0.67)
        roof_color = tuple(min(1.0, base + tint * 0.22) for base, tint in zip(roof_base, color))
        for part, triangles in zip(building["parts"], building["triangles"]):
            roof = [local_xyz(lon, lat, lon0, lat0, building["height"]) for r in part for lon, lat in r[:-1]]
            for index in triangles:
                roof_positions.extend(roof[index])
                roof_normals.extend((0.0, 1.0, 0.0))
                roof_uvs.extend((0.0, 0.0))
                roof_colors.extend(roof_color)
                roof_batch_ids.append(batch_id)
        for outer, inside in [(r, i > 0) for part in building["parts"] for i, r in enumerate(part)]:
            if len(outer) < 4:
                continue
            ring = outer[:-1]
            if len(ring) < 3:
                continue
            base = [local_xyz(lon, lat, lon0, lat0, 0.0) for lon, lat in ring]
            top = [local_xyz(lon, lat, lon0, lat0, building["height"]) for lon, lat in ring]
            signed_area = sum(
                ring[i][0] * ring[(i + 1) % len(ring)][1]
                - ring[(i + 1) % len(ring)][0] * ring[i][1]
                for i in range(len(ring))
            )
            floor_count = max(1, round(building["height"] / 3.1))
            edge_lengths: list[float] = []
            for i in range(len(ring)):
                a, b = base[i], base[(i + 1) % len(ring)]
                edge_lengths.append(math.hypot(b[0] - a[0], b[2] - a[2]))
            for i in range(len(ring)):
                j = (i + 1) % len(ring)
                a, b = base[i], base[j]
                dx, dz = b[0] - a[0], b[2] - a[2]
                edge_length = edge_lengths[i] or 1.0
                direction = 1.0 if (signed_area > 0) != inside else -1.0
                normal = (-dz / edge_length * direction, 0.0, dx / edge_length * direction)
                u0, u1 = (0.0, max(1, round(edge_length / 3.25))) if edge_length >= 1.9 else (0.01, 0.03)
                for floor in range(floor_count):
                    low = floor / floor_count
                    high = (floor + 1) / floor_count
                    corners = (
                        tuple(base[i][k] + (top[i][k] - base[i][k]) * low for k in range(3)),
                        tuple(base[j][k] + (top[j][k] - base[j][k]) * low for k in range(3)),
                        tuple(base[j][k] + (top[j][k] - base[j][k]) * high for k in range(3)),
                        tuple(base[i][k] + (top[i][k] - base[i][k]) * high for k in range(3)),
                    )
                    # glTF textures have their origin at the top left.
                    entrance = floor == 0 and edge_length >= 2.5 and not inside
                    v0, v1 = (0.995, 0.505) if entrance else (0.495, 0.005)
                    for index, uv in ((0, (u0, v0)), (1, (u1, v0)), (2, (u1, v1)),
                                      (0, (u0, v0)), (2, (u1, v1)), (3, (u0, v1))):
                        wall_positions.extend(corners[index])
                        wall_normals.extend(normal)
                        wall_uvs.extend(uv)
                        wall_colors.extend(color)
                        wall_batch_ids.append(batch_id)

    bin_bytes = bytearray()
    buffer_views: list[dict] = []
    accessors: list[dict] = []

    def add_accessor(values: list[float] | list[int], component: int, kind: str,
                     components: int, target: int | None = None, normalized: bool = False) -> int:
        packed = struct.pack("<" + ("f" if component == 5126 else "H") * len(values), *values)
        offset = len(bin_bytes)
        bin_bytes.extend(pad4(packed))
        view = {"buffer": 0, "byteOffset": offset, "byteLength": len(packed)}
        if target is not None:
            view["target"] = target
        buffer_views.append(view)
        accessor = {
            "bufferView": len(buffer_views) - 1,
            "componentType": component,
            "count": len(values) // components,
            "type": kind,
        }
        if normalized:
            accessor["normalized"] = True
        accessors.append(accessor)
        return len(accessors) - 1

    def add_geometry(positions: list[float], normals: list[float], uvs: list[float],
                     colors: list[float], batch_ids: list[int]) -> dict:
        position_accessor = add_accessor(positions, 5126, "VEC3", 3, 34962)
        pos = accessors[position_accessor]
        pos["min"] = [min(positions[i::3]) for i in range(3)]
        pos["max"] = [max(positions[i::3]) for i in range(3)]
        return {
            "POSITION": position_accessor,
            "NORMAL": add_accessor(normals, 5126, "VEC3", 3, 34962),
            "TEXCOORD_0": add_accessor(uvs, 5126, "VEC2", 2, 34962),
            "COLOR_0": add_accessor(colors, 5126, "VEC3", 3, 34962),
            "_BATCHID": add_accessor(batch_ids, 5123, "SCALAR", 1, 34962),
        }

    wall_attributes = add_geometry(wall_positions, wall_normals, wall_uvs, wall_colors, wall_batch_ids)
    roof_attributes = add_geometry(roof_positions, roof_normals, roof_uvs, roof_colors, roof_batch_ids)
    image = facade_png()
    image_offset = len(bin_bytes)
    bin_bytes.extend(pad4(image))
    buffer_views.append({"buffer": 0, "byteOffset": image_offset, "byteLength": len(image)})

    gltf = {
        "asset": {"version": "2.0", "generator": "Citybuilder Patia offline pipeline"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [
            {"attributes": wall_attributes, "mode": 4, "material": 0},
            {"attributes": roof_attributes, "mode": 4, "material": 1},
        ]}],
        "materials": [
            {"pbrMetallicRoughness": {
                "baseColorTexture": {"index": 0},
                "metallicFactor": 0.0,
                "roughnessFactor": 0.92,
            }, "doubleSided": True},
            {"pbrMetallicRoughness": {
                "baseColorFactor": [0.92, 0.92, 0.92, 1.0],
                "metallicFactor": 0.04,
                "roughnessFactor": 0.88,
            }, "doubleSided": True},
        ],
        "textures": [{"sampler": 0, "source": 0}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
        "images": [{"bufferView": len(buffer_views) - 1, "mimeType": "image/png"}],
        "accessors": accessors,
        "bufferViews": buffer_views,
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
        "roof": [b["roof"] for b in buildings],
    }, separators=(",", ":")).encode("utf-8"))
    batch_table += b" " * (-(28 + len(feature) + len(batch_table)) % 8)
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
    west = min(b["bounds"][0] for b in buildings)
    south = min(b["bounds"][1] for b in buildings)
    east = max(b["bounds"][2] for b in buildings)
    north = max(b["bounds"][3] for b in buildings)
    height = max((b["height"] for b in buildings), default=9.0)
    return [math.radians(west), math.radians(south), math.radians(east), math.radians(north), 0.0, height]


def main() -> int:
    buildings = parse_buildings()
    if not buildings:
        print("No valid Patia building footprints found", file=sys.stderr)
        return 1
    triangulate(buildings)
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
            "geometricError": 0,
            "content": {"uri": content.name},
            "transform": matrix(lon0, lat0),
        })

    west = math.radians(min(b["bounds"][0] for b in buildings))
    south = math.radians(min(b["bounds"][1] for b in buildings))
    east = math.radians(max(b["bounds"][2] for b in buildings))
    north = math.radians(max(b["bounds"][3] for b in buildings))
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

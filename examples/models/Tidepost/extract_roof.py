"""Export the west roof from the open Tidepost .blend to Hilo's offline meshlet cooker.

blender --background examples/models/Tidepost/tidepost-harbor.blend \
    --python examples/models/Tidepost/extract_roof.py -- reports/tidepost-roof-source
npm run geometry:cook -- reports/tidepost-roof-source/roof.json reports/tidepost-roof-pages

The selected output directory receives roof.json and roof-palette.png.
"""
import json
import math
from pathlib import Path
import struct
import sys
import zlib

import bpy


def y_up(vector):
    return (vector.x, vector.z, -vector.y)


def png_chunk(kind, data):
    return (struct.pack(">I", len(data)) + kind + data
            + struct.pack(">I", zlib.crc32(kind + data)))


def extract(directory):
    roof = bpy.context.scene.objects["Post office | pantile roof"]
    mesh = roof.data
    mesh.calc_loop_triangles()
    paint = mesh.color_attributes["Paint"]
    if paint.domain != "CORNER":
        raise ValueError("The pantile mesh requires corner-domain Paint.")
    colors = [tuple(round(255 * channel) for channel in entry.color_srgb[:3])
              for entry in paint.data]
    palette = sorted(set(colors))
    width = len(palette)
    slots = {color: (i + 0.5) / width for i, color in enumerate(palette)}
    normal_matrix = roof.matrix_world.to_3x3().inverted().transposed()
    positions, normals, uvs, indices, corner_normals = [], [], [], [], []
    vertices = {}
    for triangle in mesh.loop_triangles:
        for loop_index in triangle.loops:
            loop = mesh.loops[loop_index]
            color = colors[loop_index]
            key = (loop.vertex_index, color)
            if key not in vertices:
                vertices[key] = len(positions) // 3
                v = mesh.vertices[loop.vertex_index]
                positions.extend(y_up(roof.matrix_world @ v.co))
                normal = (normal_matrix @ v.normal).normalized()
                normals.extend(y_up(normal))
                uvs.extend((slots[color], 0.5))
            indices.append(vertices[key])
            normal = (normal_matrix @ mesh.corner_normals[loop_index].vector).normalized()
            if not math.isclose(normal.length, 1.0, abs_tol=1e-5):
                raise ValueError("Source contains a zero-length corner normal.")
            corner_normals.extend(y_up(normal))
    directory.mkdir(parents=True, exist_ok=True)
    data = dict(positions=positions, normals=normals, uv0=uvs, indices=indices,
                cornerNormals=corner_normals)
    (directory / "roof.json").write_text(json.dumps(data, separators=(",", ":")))
    scanline = b"\0" + bytes(channel for rgb in palette for channel in rgb)
    image = (b"\x89PNG\r\n\x1a\n"
             + png_chunk(b"IHDR", struct.pack(">IIBBBBB", width, 1, 8, 2, 0, 0, 0))
             + png_chunk(b"IDAT", zlib.compress(scanline))
             + png_chunk(b"IEND", b""))
    (directory / "roof-palette.png").write_bytes(image)
    return {"triangles": len(indices) // 3, "palette": width}


if __name__ == "__main__":
    extract(Path(sys.argv[sys.argv.index("--") + 1]))

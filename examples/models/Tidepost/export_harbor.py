"""Export all seven GLBs and cells.json from the editable Tidepost Blender project.

blender --background examples/models/Tidepost/tidepost-harbor.blend --python-exit-code 1 \
    --python examples/models/Tidepost/export_harbor.py -- reports/tidepost-export

Choose a new destination directory. From Blender MCP, use runpy.run_path(script_path)
and call its export_harbor(Path(destination)) function. The exporter only evaluates the
two authored scenes. Place static meshes under West/Beacon/East | detail or their
matching editable proxy collections. Keep the west pantile roof as a separate named
single-material assembly. Geometry edits to that roof also require running extract_roof.py
and the meshlet cooker as documented in that script.
"""
from collections import defaultdict
import json
from pathlib import Path
import re
import struct
import sys
from tempfile import TemporaryDirectory

import bpy
import numpy as np

ROOF = "Post office | pantile roof"
SCENES = {"detail": "Tidepost Harbor", "coarse": "Tidepost Harbor | coarse proxies"}


def select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def prepare_cell(cell, level, scratch):
    window = bpy.context.window
    window.scene = source_scene = bpy.data.scenes[SCENES[level]]
    suffix = "detail" if level == "detail" else "editable proxy"
    collection = source_scene.collection.children[f"{cell.title()} | {suffix}"]
    deps = bpy.context.evaluated_depsgraph_get()
    copies = []
    for original in collection.all_objects:
        if original.type != "MESH" or original.hide_render:
            continue
        evaluated = original.evaluated_get(deps)
        mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=deps)
        obj = bpy.data.objects.new("Tidepost export source", mesh)
        scratch.collection.objects.link(obj)
        obj.matrix_world = evaluated.matrix_world.copy()
        for i, slot in enumerate(evaluated.material_slots):
            mesh.materials[i] = slot.material
        name = re.sub(r"\.\d{3,}$", "", original.name.removeprefix("Proxy | "))
        obj["tidepost_roof"] = cell == "west" and name == ROOF
        if level == "coarse" and len(mesh.materials) == 1 and name.startswith(f"{cell.title()} | "):
            obj["tidepost_proxy_name"] = name
        copies.append(obj)
    window.scene = scratch
    batches = defaultdict(list)
    for obj in copies:
        # Support new multi-material architecture without duplicating its materials across batches.
        if len({p.material_index for p in obj.data.polygons}) > 1:
            select([obj])
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.mesh.separate(type="MATERIAL")
            bpy.ops.object.mode_set(mode="OBJECT")
            pieces = list(bpy.context.selected_objects)
        else:
            pieces = [obj]
        for piece in pieces:
            if not piece.data.polygons:
                continue
            material = piece.material_slots[piece.data.polygons[0].material_index].material
            if material is None:
                raise ValueError(f"Missing material on {piece.name}")
            batches[bool(piece["tidepost_roof"]), material].append(piece)
    merged = []
    for i, ((roof, material), pieces) in enumerate(batches.items()):
        # An identity anchor bakes object and parent transforms into a common world-space mesh.
        mesh = bpy.data.meshes.new("Tidepost export mesh")
        anchor = bpy.data.objects.new(f"Tidepost export batch {i}", mesh)
        scratch.collection.objects.link(anchor)
        colors = pieces[0].data.color_attributes
        active_color = colors.active_color.name if colors.active_color else None
        render_color = colors[colors.render_color_index].name if colors.render_color_index >= 0 else None
        proxy_label = pieces[0].get("tidepost_proxy_name") if len(pieces) == 1 else None
        select([anchor, *pieces])
        bpy.ops.object.join()
        # Joining into an empty anchor otherwise clears the glTF importer's active paint layer.
        colors = mesh.color_attributes
        if active_color:
            colors.active_color_index = colors.find(active_color)
        if render_color:
            colors.render_color_index = colors.find(render_color)
        # Blender datablock names are global; apply the authored runtime name in the GLB JSON.
        material_name = re.sub(r"\.\d{3,}$", "", material.name)
        name = ROOF if roof else (proxy_label or f"{cell.title()} | {material_name}")
        merged.append((anchor, name, roof))
    if not merged or (cell == "west" and sum(roof for _, _, roof in merged) != 1):
        raise ValueError(f"{cell}/{level}: missing district geometry or unique single-material roof")
    return merged


def write_packet(directory, filename, items):
    path = directory / filename
    select([obj for obj, _, _ in items])
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, use_active_scene=True,
                              export_yup=True, export_animations=False, export_cameras=False,
                              export_lights=False, export_attributes=False, export_extras=False)
    raw = path.read_bytes()
    length = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20 + length])
    runtime_names = {obj.name: name for obj, name, _ in items}
    for node in doc["nodes"]:
        node["name"] = runtime_names[node["name"]]
        doc["meshes"][node["mesh"]]["name"] = node["name"]
        if any(field in node for field in ("matrix", "translation", "rotation", "scale")):
            raise ValueError(f"{filename}: expected baked world coordinates")
    # Preserve the glTF writer's actual binary payload, materials and packed images.
    encoded = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    binary_chunk = raw[20 + length:]
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 20 + len(encoded) + len(binary_chunk))
                     + struct.pack("<I4s", len(encoded), b"JSON") + encoded + binary_chunk)
    # Read exported POSITION accessors. This excludes unused mesh vertices and respects Y-up.
    points = []
    for mesh in doc["meshes"]:
        for primitive in mesh["primitives"]:
            position = doc["accessors"][primitive["attributes"]["POSITION"]]
            view = doc["bufferViews"][position["bufferView"]]
            points.append(np.ndarray((position["count"], 3), dtype="<f4", buffer=binary_chunk,
                                     offset=8 + view.get("byteOffset", 0) + position.get("byteOffset", 0),
                                     strides=(view.get("byteStride", 12), 4)))
    return np.concatenate(points)


def export_harbor(destination):
    destination = Path(destination).resolve()
    if destination.exists():
        raise FileExistsError(f"Choose a new export directory: {destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    original_scene = bpy.context.window.scene
    scratch = bpy.data.scenes.new("Tidepost temporary export")
    original_meshes = set(bpy.data.meshes)
    try:
        with TemporaryDirectory(dir=destination.parent) as temporary:
            staging = Path(temporary) / "harbor"
            staging.mkdir()
            manifest = {}
            for cell in ("west", "beacon", "east"):
                points = []
                for level in ("coarse", "detail"):
                    items = prepare_cell(cell, level, scratch)
                    if cell == "west" and level == "detail":
                        roof = [item for item in items if item[2]]
                        points.append(write_packet(staging, "west-roof-detail.glb", roof))
                        manifest["westRoof"] = (staging / "west-roof-detail.glb").stat().st_size
                        items = [item for item in items if not item[2]]
                    points.append(write_packet(staging, f"{cell}-{level}.glb", items))
                    for obj in list(scratch.objects):
                        bpy.data.objects.remove(obj, do_unlink=True)
                positions = np.concatenate(points).astype(np.float64)
                center = np.round((positions.min(axis=0) + positions.max(axis=0)) / 2, 5)
                radius = np.linalg.norm(positions - center, axis=1).max()
                manifest[cell] = dict(center=center.tolist(), radius=round(float(radius) + 0.0001, 5),
                                      detailBytes=(staging / f"{cell}-detail.glb").stat().st_size)
            # Keep the XYZ vector together in the reviewed manifest.
            formatted = re.sub(r"\[\s*([-+0-9.eE,\s]+?)\s*\]",
                               lambda match: "[" + " ".join(match[1].split()) + "]",
                               json.dumps(manifest, indent=2))
            (staging / "cells.json").write_text(formatted + "\n", encoding="utf-8")
            staging.rename(destination)
    finally:
        bpy.context.window.scene = original_scene
        for obj in list(scratch.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.scenes.remove(scratch)
        for mesh in set(bpy.data.meshes) - original_meshes:
            if not mesh.users:
                bpy.data.meshes.remove(mesh)
    return manifest


if __name__ == "__main__":
    export_harbor(Path(sys.argv[sys.argv.index("--") + 1]))

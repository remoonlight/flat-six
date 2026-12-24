/** Lossless PET packaging, not a geometry conversion. No source file is overwritten.
 * node scripts/split-pet-981-assets.mjs --source-dir SOURCE --out-dir OUTPUT
 * Optional --module-out writes the renderer's explicit Vite asset dependencies.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const limit = 100 * 1024 * 1024;
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
export const plan = [
  { source: "powercase-981.glb", group: "powercase", parts: [
    ["010-000-block", "010-000", ["tripo_part_20"]],
    ["320-000-housing", "320-000", ["tripo_part_18", "PDK981__upperEndCap", "PDK981__lowerEndCap"]],
    ["320-005-flange-pan", "320-005", ["PDK981__flange", "PDK981__pan"]],
    ["360-000-cooling", "360-000", ["PDK981__cooler", "PDK981__gearOilCooler", "PDK981__lines", "PDK981__pipes"]],
  ] },
  { source: "intake-981.glb", group: "intake", parts: [
    ["107-010-banks", "107-010", ["Intake 01-06", "Intake 07-12"]],
    ["107-010-plenum", "107-010", ["Centre plenum"]],
    ["107-010-throttle", "107-010", ["Throttle body"]],
  ] },
  { source: "rear-carrier-981.glb", group: "carrier", parts: [
    ["501-001-carrier", "501-001", ["RearCarrier981__casting"]],
  ] },
];

export function readGlb(bytes) {
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const jsonLength = bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a);
  const document = JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength));
  const start = 20 + jsonLength;
  assert.equal(bytes.readUInt32LE(start + 4), 0x004e4942);
  assert.equal(start + 8 + bytes.readUInt32LE(start), bytes.length);
  return { document, binary: bytes.subarray(start + 8) };
}

function select(document, binary, names) {
  // Reject unsupported inputs rather than silently dropping scene features.
  for (const key of ["animations", "skins", "images", "extensionsUsed"]) {
    assert.equal(document[key]?.length ?? 0, 0, `unsupported ${key}`);
  }
  assert.equal(document.buffers.length, 1);
  assert.equal(document.buffers[0].uri, undefined);
  const selected = new Set();
  const found = [];
  document.nodes.forEach((node, index) => {
    if (names.includes(node.name)) {
      assert.notEqual(node.mesh, undefined);
      assert.equal(node.children?.length ?? 0, 0);
      selected.add(index);
      found.push(node.name);
    }
  });
  assert.deepEqual(found.sort(), [...names].sort(), "missing or duplicate PET node");
  // Retain ancestor transforms without baking or rounding matrices.
  let changed = true;
  while (changed) {
    changed = false;
    document.nodes.forEach((node, index) => {
      if (!selected.has(index) && node.children?.some(i => selected.has(i))) {
        selected.add(index); changed = true;
      }
    });
  }
  const nodeIds = [...selected].sort((a,b) => a-b);
  const meshIds = [...new Set(nodeIds.map(i => document.nodes[i].mesh).filter(i => i !== undefined))].sort((a,b) => a-b);
  const accessorIds = new Set();
  for (const i of meshIds) for (const primitive of document.meshes[i].primitives) {
    assert.equal(primitive.extensions, undefined);
    Object.values(primitive.attributes).forEach(i => accessorIds.add(i));
    if (primitive.indices !== undefined) accessorIds.add(primitive.indices);
    for (const target of primitive.targets ?? []) Object.values(target).forEach(i => accessorIds.add(i));
  }
  const accessors = [...accessorIds].sort((a,b) => a-b);
  const viewIds = [...new Set(accessors.map(i => {
    const accessor = document.accessors[i];
    assert.equal(accessor.sparse, undefined);
    assert.notEqual(accessor.bufferView, undefined);
    return accessor.bufferView;
  }))].sort((a,b) => a-b);
  const remap = (ids, i) => { const n = ids.indexOf(i); assert(n >= 0); return n; };
  const result = structuredClone(document);
  result.nodes = nodeIds.map(i => {
    const node = structuredClone(document.nodes[i]);
    if (node.mesh !== undefined) node.mesh = remap(meshIds, node.mesh);
    if (node.children) node.children = node.children.filter(i => selected.has(i)).map(i => remap(nodeIds,i));
    return node;
  });
  result.scenes = document.scenes.map(scene => ({...scene, nodes: scene.nodes.filter(i => selected.has(i)).map(i => remap(nodeIds,i))}));
  result.meshes = meshIds.map(i => {
    const mesh = structuredClone(document.meshes[i]);
    for (const p of mesh.primitives) {
      for (const key of Object.keys(p.attributes)) p.attributes[key] = remap(accessors,p.attributes[key]);
      if (p.indices !== undefined) p.indices = remap(accessors,p.indices);
      for (const target of p.targets ?? []) for (const key of Object.keys(target)) target[key] = remap(accessors,target[key]);
    }
    return mesh;
  });
  result.accessors = accessors.map(i => ({...document.accessors[i], bufferView:remap(viewIds,document.accessors[i].bufferView)}));
  const chunks = viewIds.map(i => {
    const view = document.bufferViews[i];
    assert.equal(view.buffer, 0);
    const start = view.byteOffset ?? 0;
    assert(start + view.byteLength <= binary.length);
    return binary.subarray(start, start + view.byteLength);
  });
  result.bufferViews = viewIds.map(i => ({...document.bufferViews[i]}));
  return { document: result, chunks };
}

function pack({document, chunks}) {
  const out = structuredClone(document);
  let offset = 0;
  const data = [];
  chunks.forEach((chunk, i) => {
    out.bufferViews[i] = {...out.bufferViews[i], buffer:0, byteOffset:offset};
    const padding = (4 - chunk.length % 4) % 4;
    data.push(chunk, Buffer.alloc(padding));
    offset += chunk.length + padding;
  });
  out.buffers = [{byteLength:offset}];
  let json = Buffer.from(JSON.stringify(out));
  json = Buffer.concat([json, Buffer.alloc((4-json.length%4)%4,0x20)]);
  const header = Buffer.alloc(20);
  header.write("glTF"); header.writeUInt32LE(2,4);
  header.writeUInt32LE(28+json.length+offset,8);
  header.writeUInt32LE(json.length,12); header.writeUInt32LE(0x4e4f534a,16);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(offset); binHeader.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([header,json,binHeader,...data]);
}

export function splitPetAssets(sourceDir, outDir, moduleOut) {
  assert(!fs.existsSync(outDir), `output already exists: ${outDir}`);
  fs.mkdirSync(outDir, {recursive:true});
  const manifest = {version:1, groups:{}, sources:[], files:[]};
  const write = (name, bytes) => {
    assert(bytes.length < limit, `${name} must be below 100 MiB`);
    fs.writeFileSync(path.join(outDir,name),bytes,{flag:"wx"});
    manifest.files.push({path:name,bytes:bytes.length,sha256:sha(bytes)});
  };
  for (const spec of plan) {
    const bytes = fs.readFileSync(path.join(sourceDir,spec.source));
    const {document,binary} = readGlb(bytes);
    const covered = spec.parts.flatMap(p=>p[2]);
    assert.equal(new Set(covered).size,covered.length);
    assert.deepEqual(document.nodes.filter(n=>n.mesh!==undefined).map(n=>n.name).sort(), [...covered].sort());
    manifest.sources.push({path:spec.source,bytes:bytes.length,sha256:sha(bytes)});
    const entries = manifest.groups[spec.group] = [];
    for (const [id,petFigure,names] of spec.parts) {
      const part = select(document,binary,names);
      const glb = pack(part);
      if (glb.length < limit) {
        const file = id + ".glb";
        write(file,glb);
        entries.push({id,petFigure,path:file,nodes:names});
      } else {
        const buffers = part.chunks.map((chunk,i) => {
          const file = `${id}-${i+1}.bin`;
          write(file,chunk);
          part.document.bufferViews[i] = {...part.document.bufferViews[i],buffer:i,byteOffset:0};
          return {uri:file,byteLength:chunk.length};
        });
        part.document.buffers = buffers;
        const file = id + ".gltf";
        write(file,Buffer.from(JSON.stringify(part.document,null,2)+"\n"));
        entries.push({id,petFigure,path:file,nodes:names,buffers:buffers.map(b=>b.uri)});
      }
    }
  }
  fs.writeFileSync(path.join(outDir,"manifest.json"),JSON.stringify(manifest,null,2)+"\n",{flag:"wx"});
  if (moduleOut) {
    const imports = [], groups = [];
    const url = p => `new URL("../assets/pet-981/${p}", import.meta.url).href`;
    for (const [group,entries] of Object.entries(manifest.groups)) {
      const rows = entries.map(entry => {
        if (!entry.buffers) return `    { url: ${url(entry.path)} },`;
        const variable = "pet_" + entry.id.replaceAll("-","_");
        imports.push(`import ${variable} from "../assets/pet-981/${entry.path}?raw";`);
        return `    { json: ${variable}, buffers: [${entry.buffers.map(url).join(", ")}] },`;
      });
      groups.push(`  "pet-981:${group}": [\n${rows.join("\n")}\n  ],`);
    }
    fs.writeFileSync(moduleOut,`// Generated by scripts/split-pet-981-assets.mjs. Explicit URLs are required by Vite.\nimport type { PetModelSource } from "./pet-model-loader";\n${imports.join("\n")}\n\nexport const petModelSources: Readonly<Record<string, readonly PetModelSource[]>> = {\n${groups.join("\n")}\n};\n`);
  }
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const arg = name => { const i=process.argv.indexOf(name); assert(i>=0,`missing ${name}`); return path.resolve(process.argv[i+1]); };
  const manifest = splitPetAssets(arg("--source-dir"),arg("--out-dir"),process.argv.includes("--module-out") ? arg("--module-out") : undefined);
  console.log(`PASS: ${Object.values(manifest.groups).flat().length} PET packages, ${manifest.files.length} files, max ${(Math.max(...manifest.files.map(f=>f.bytes))/1024/1024).toFixed(2)} MiB; all below 100 MiB.`);
}

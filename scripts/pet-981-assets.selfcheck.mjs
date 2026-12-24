/** Verify PET package integrity, and exercise the actual renderer loader in Node.
 * Optional --baseline-dir DIR proves byte-for-byte geometry/transform preservation
 * against the three original GLBs (retained locally, never required by a clone).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import * as THREE from "three";
import { readGlb, plan } from "./split-pet-981-assets.mjs";

const root = path.resolve(import.meta.dirname,"..");
const dir = path.join(root,"apps/desktop/src/assets/pet-981");
const manifest = JSON.parse(fs.readFileSync(path.join(dir,"manifest.json"),"utf8"));
const sha = data => crypto.createHash("sha256").update(data).digest("hex");
const entries = Object.values(manifest.groups).flat();
assert.equal(entries.length,8);
assert.equal(new Set(entries.map(e=>e.id)).size,entries.length);
for (const file of manifest.files) {
  assert.equal(path.basename(file.path),file.path);
  const bytes = fs.readFileSync(path.join(dir,file.path));
  assert(bytes.length < 100*1024*1024,`${file.path} exceeds limit`);
  assert.equal(bytes.length,file.bytes);
  assert.equal(sha(bytes),file.sha256);
}
assert.deepEqual(fs.readdirSync(dir).sort(),["manifest.json",...manifest.files.map(f=>f.path)].sort());
const read = name => {
  const bytes=fs.readFileSync(path.join(dir,name));
  if(name.endsWith(".glb")) {
    const {document,binary}=readGlb(bytes);
    return {document,buffers:[binary]};
  }
  const document=JSON.parse(bytes);
  return {document,buffers:document.buffers.map(b=>{
    assert.equal(path.basename(b.uri),b.uri);
    const data=fs.readFileSync(path.join(dir,b.uri));
    assert.equal(data.length,b.byteLength);
    return data;
  })};
};
const records=new Map();
const signature = (document,buffers,node) => {
  const accessor = i => {
    const a=document.accessors[i], view=document.bufferViews[a.bufferView];
    const start=view.byteOffset??0, buffer=buffers[view.buffer];
    assert(start+view.byteLength<=buffer.length);
    const {bufferView,...definition}=a;
    const {buffer:bufferIndex,byteOffset,...layout}=view;
    return {definition,layout,sha256:sha(buffer.subarray(start,start+view.byteLength))};
  };
  const world = i => {
    const n=document.nodes[i], local=new THREE.Matrix4();
    if(n.matrix) local.fromArray(n.matrix);
    else local.compose(new THREE.Vector3(...(n.translation??[0,0,0])),new THREE.Quaternion(...(n.rotation??[0,0,0,1])),new THREE.Vector3(...(n.scale??[1,1,1])));
    const parent=document.nodes.findIndex(n=>n.children?.includes(i));
    return parent<0?local:world(parent).multiply(local);
  };
  const mesh=document.meshes[node.mesh];
  return {
    matrix:world(document.nodes.indexOf(node)).elements,
    mesh:{...mesh,primitives:mesh.primitives.map(p=>({
      ...p,attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,i])=>[k,accessor(i)])),
      ...(p.indices===undefined?{}:{indices:accessor(p.indices)}),
    }))},materials:document.materials,
  };
};
for (const entry of entries) {
  const {document,buffers}=read(entry.path);
  const nodes=document.nodes.filter(n=>n.mesh!==undefined);
  assert.deepEqual(nodes.map(n=>n.name).sort(),[...entry.nodes].sort());
  for(const node of nodes) {
    assert(!records.has(node.name),`duplicate mesh ${node.name}`);
    records.set(node.name,{signature:signature(document,buffers,node),document,node});
  }
}
assert.equal(records.size,15);
console.log(`PASS: 8 PET packages / 15 named meshes / ${manifest.files.length} hashed files; max ${(Math.max(...manifest.files.map(f=>f.bytes))/1024/1024).toFixed(2)} MiB.`);

const i=process.argv.indexOf("--baseline-dir");
if(i>=0) {
  const baseline=path.resolve(process.argv[i+1]);
  for(const spec of plan) {
    const bytes=fs.readFileSync(path.join(baseline,spec.source));
    assert.equal(sha(bytes),manifest.sources.find(s=>s.path===spec.source).sha256);
    const {document,binary}=readGlb(bytes);
    for(const node of document.nodes.filter(n=>n.mesh!==undefined)) {
      assert.deepEqual(records.get(node.name)?.signature,signature(document,[binary],node),node.name);
    }
  }
  console.log("PASS: all 15 mesh attribute/index bytes, counts, material definitions and world matrices exactly match the original GLBs.");
}

// Compile production TS without changing its loading logic. Only raw imports and
// Vite's new URL expressions are substituted with fixture URLs for this Node test.
const temporary=fs.mkdtempSync(path.join(root,".local/pet-runtime-"));
const server=http.createServer((request,response)=>{
  const file=decodeURIComponent((request.url??"").slice(1));
  if(!manifest.files.some(f=>f.path===file)) { response.writeHead(404).end(); return; }
  response.setHeader("Content-Length",fs.statSync(path.join(dir,file)).size);
  fs.createReadStream(path.join(dir,file)).pipe(response);
});
server.listen(0,"127.0.0.1");
await new Promise(resolve=>server.once("listening",resolve));
const base=`http://127.0.0.1:${server.address().port}/`;
if(!globalThis.ProgressEvent)globalThis.ProgressEvent=class { constructor(type,init) { this.type=type; Object.assign(this,init); } };
const compile=(name,code)=>{
  const dest=path.join(temporary,name+".mjs");
  fs.writeFileSync(dest,ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);
  return pathToFileURL(dest).href;
};
try {
  const components=path.join(root,"apps/desktop/src/components");
  const loaderUrl=compile("loader",fs.readFileSync(path.join(components,"pet-model-loader.ts"),"utf8"));
  let sources=fs.readFileSync(path.join(components,"pet-model-sources.ts"),"utf8");
  sources=sources.replace(/import (\w+) from "([^\"]+)\?raw";/g,(_,name,file)=>
    `const ${name} = ${JSON.stringify(fs.readFileSync(path.resolve(components,file),"utf8"))};`);
  sources=sources.replace(/new URL\("\.\.\/assets\/pet-981\/([^\"]+)", import\.meta\.url\)\.href/g,(_,file)=>JSON.stringify(base+file));
  const {loadPetModelGroup}=await import(loaderUrl);
  const {petModelSources}=await import(compile("sources",sources));
  assert.deepEqual(Object.keys(petModelSources).sort(),["pet-981:carrier","pet-981:intake","pet-981:powercase"]);
  let total=0;
  for(const [key,sources] of Object.entries(petModelSources)) {
    const group=await loadPetModelGroup(sources);
    const expected=manifest.groups[key.split(":")[1]].flatMap(e=>e.nodes);
    let count=0;
    group.traverse(node=>{
      if(!(node instanceof THREE.Mesh))return;
      const name=expected.find(n=>THREE.PropertyBinding.sanitizeNodeName(n)===node.name);
      assert(name,`unexpected runtime node ${node.name}`);
      const record=records.get(name);
      const primitives=record.signature.mesh.primitives;
      assert.equal(primitives.length,1);
      for(const [attribute,a] of Object.entries(primitives[0].attributes)) {
        const runtime=node.geometry.getAttribute(attribute.toLowerCase());
        assert.equal(runtime.count,a.definition.count);
        assert.equal(sha(Buffer.from(runtime.array.buffer,runtime.array.byteOffset,runtime.array.byteLength)),a.sha256,`${name} ${attribute}`);
      }
      const indices=node.geometry.index;
      assert.equal(indices.count,primitives[0].indices.definition.count);
      assert.equal(sha(Buffer.from(indices.array.buffer,indices.array.byteOffset,indices.array.byteLength)),primitives[0].indices.sha256);
      node.matrixWorld.elements.forEach((value,i)=>assert(Math.abs(value-record.signature.matrix[i])<1e-12,`${name} world matrix`));
      node.geometry.dispose();
      for(const material of Array.isArray(node.material)?node.material:[node.material])material.dispose();
      count++;
    });
    assert.equal(count,expected.length);
    total+=count;
    console.log(`PASS: production loader ${key}: ${count} meshes; decoded bytes and world matrices unchanged.`);
  }
  assert.equal(total,15);
  await assert.rejects(loadPetModelGroup([{json:'{"buffers":[]}',buffers:[base+"missing.bin"]}]),/PET buffer count mismatch/);
  console.log("PASS: incomplete PET buffer declarations reject; no fallback masks missing files.");
} finally {
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  fs.rmSync(temporary,{recursive:true});
}

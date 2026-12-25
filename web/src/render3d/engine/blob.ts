import * as THREE from "three";

/** Up to `max` flat discs with a soft edge, lying on the floor: the shadows where no shadow map runs. */
export function blobMesh(max: number): THREE.InstancedMesh {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d");
  if (!g) throw new Error("the browser gave no 2D context for the blob shadow");
  const grad = g.createRadialGradient(16, 16, 2, 16, 16, 16);
  grad.addColorStop(0, "rgba(0,0,0,0.55)");
  grad.addColorStop(0.6, "rgba(0,0,0,0.28)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const map = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.userData.noBake = true;
  mesh.userData.live = true;
  mesh.userData.nobatch = true;
  mesh.userData.nopick = true;
  mesh.renderOrder = 1;
  mesh.count = 0;
  return mesh;
}

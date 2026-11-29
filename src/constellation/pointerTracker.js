import * as THREE from 'three';

export class PointerTracker {
  constructor(camera, smoothing = 0.12) {
    this.camera = camera;
    this.smoothing = smoothing;
    this.ndc = new THREE.Vector2(0, 0);
    this.smoothNdc = new THREE.Vector2(0, 0);
    this.world = new THREE.Vector3(999, 999, 0);
    this.smoothWorld = new THREE.Vector3(999, 999, 0);
    this.prevSmoothWorld = new THREE.Vector3(999, 999, 0);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.active = false;
    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerLeave = this._onPointerLeave.bind(this);

    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerleave', this._onPointerLeave);
  }

  _onPointerMove(event) {
    this.ndc.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.ndc.y = -(event.clientY / window.innerHeight) * 2 + 1;
    this.active = true;
  }

  _onPointerLeave() {
    this.active = false;
  }

  get isActive() {
    return this.active;
  }

  update() {
    if (!this.active) {
      this.smoothNdc.lerp(new THREE.Vector2(0, 0), 0.03);
      this.smoothWorld.set(999, 999, 0);
      this.prevSmoothWorld.copy(this.smoothWorld);
      this.velocity.set(0, 0, 0);
      return;
    }

    this.smoothNdc.lerp(this.ndc, this.smoothing);
    this.raycaster.setFromCamera(this.smoothNdc, this.camera);
    this.raycaster.ray.intersectPlane(this.plane, this.world);

    if (this.smoothWorld.x > 500) {
      this.smoothWorld.copy(this.world);
      this.prevSmoothWorld.copy(this.world);
    } else {
      this.prevSmoothWorld.copy(this.smoothWorld);
      this.smoothWorld.lerp(this.world, Math.min(1, this.smoothing * 1.6));
    }

    this.velocity.subVectors(this.smoothWorld, this.prevSmoothWorld);
  }

  dispose() {
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerleave', this._onPointerLeave);
  }
}
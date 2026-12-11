/* Characters: one CC0 Kenney rig (Animated Characters 2), cloned per passenger,
   posed procedurally so the walk, idle and hand-over read as real movement.
   Bone rotations are applied as offsets from the rig's rest pose, never as
   absolute values, because the rest pose carries the FBX axis conversion. */
window.CHARS = (function () {
  var proto = null;
  var skins = [];
  var baseScale = 0.00464; // rig is about 377 units tall, scaled to about 1.75 m
  var _q = new THREE.Quaternion();
  var _e = new THREE.Euler();

  function b64ToBuf(b64) {
    var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }

  function makeSkinTexture(b64) {
    var img = new Image();
    var tex = new THREE.Texture(img);
    img.onload = function () { tex.needsUpdate = true; };
    img.src = "data:image/png;base64," + b64;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipMapLinearFilter;
    tex.generateMipmaps = true;
    return tex;
  }

  function load(onReady, onError) {
    try {
      // this three.js build returns the parsed object rather than calling a callback
      proto = new THREE.FBXLoader().parse(b64ToBuf(window.CHARACTER_FBX_B64), "");
      var list = window.SKINS || [];
      for (var i = 0; i < list.length; i++) skins.push(makeSkinTexture(list[i].b64));
      onReady();
    } catch (e) { if (onError) onError(e && e.message ? e.message : e); }
  }

  var tints = [0xffffff, 0xf2d5b3, 0xd8b48f, 0xbfa07c, 0xe8e0d0, 0xcfd8e8];

  function make(variant) {
    var c = THREE.SkeletonUtils.clone(proto);
    c.scale.setScalar(baseScale * (0.92 + (variant % 5) * 0.035));
    var bones = {}, rest = {}, mesh = null;
    c.traverse(function (o) {
      if (o.isBone) {
        bones[o.name] = o;
        rest[o.name] = { q: o.quaternion.clone(), y: o.position.y };
      }
      if (o.isSkinnedMesh && !mesh) mesh = o;
    });
    if (mesh) {
      var mat = new THREE.MeshLambertMaterial({ map: skins.length ? skins[variant % skins.length] : null });
      mat.color.setHex(tints[variant % tints.length]);
      mesh.material = mat;
      mesh.frustumCulled = false;
    }
    return {
      root: c, bones: bones, rest: rest, mesh: mesh,
      phase: Math.random() * Math.PI * 2,
      walkW: 0, talkW: 0, reachW: 0, senior: false
    };
  }

  function setRot(ch, name, x, y, z) {
    var b = ch.bones[name];
    var r = ch.rest[name];
    if (!b || !r) return;
    _e.set(x, y, z, "XYZ");
    _q.setFromEuler(_e);
    b.quaternion.copy(r.q).multiply(_q);
  }

  function armTo(ch, side, a) {
    if (a > 1.25) a = 1.25;
    if (a < -0.55) a = -0.55;
    if (side === "L") setRot(ch, "LeftArm", 1.24 * a, 0, -1.24 + 0.94 * a);
    else setRot(ch, "RightArm", -1.24 + 0.74 * a, 0, 1.10 * a);
  }

  // dt in seconds; opts: walk 0..1, talk 0..1, reach 0..1, walkRate
  function pose(ch, dt, opts) {
    var speed = opts.walkRate || 5.2;
    ch.phase += dt * speed;
    var p = ch.phase;

    ch.walkW += ((opts.walk || 0) - ch.walkW) * Math.min(1, dt * 8);
    ch.talkW += ((opts.talk || 0) - ch.talkW) * Math.min(1, dt * 6);
    ch.reachW += ((opts.reach || 0) - ch.reachW) * Math.min(1, dt * 5);
    var w = ch.walkW, tw = ch.talkW, rw = ch.reachW;
    var breathe = Math.sin(p * 0.35) * 0.012;

    // hips: bob twice per stride, sway once
    var hips = ch.bones.Hips, hipsRest = ch.rest.Hips;
    if (hips && hipsRest) {
      var bob = Math.abs(Math.sin(p)) * 0.02 * w;
      hips.position.y = hipsRest.y + bob * 12;
    }
    setRot(ch, "Hips", breathe * 0.3, Math.sin(p) * 0.05 * w, Math.sin(p) * 0.06 * w);
    setRot(ch, "Spine", 0.02 + breathe + 0.05 * w, Math.sin(p) * -0.04 * w, 0);
    setRot(ch, "Chest", 0.01 + breathe * 0.6, Math.sin(p) * -0.03 * w, 0);

    var nod = Math.sin(p * 2.1) * 0.06 * tw;
    setRot(ch, "Neck", 0.02 + nod, Math.sin(p * 0.23) * 0.1 * (1 - w), 0);
    setRot(ch, "Head", nod * 0.8, Math.sin(p * 0.19) * 0.09 * (1 - w), Math.sin(p * 0.3) * 0.02);

    // legs: swing about X, knee bends on the back swing
    var swing = Math.sin(p) * 0.5 * w;
    var kneeL = Math.max(0, -Math.sin(p)) * 0.9 * w;
    var kneeR = Math.max(0, Math.sin(p)) * 0.9 * w;
    setRot(ch, "LeftUpLeg", -swing, 0, 0);
    setRot(ch, "RightUpLeg", swing, 0, 0);
    setRot(ch, "LeftLeg", kneeL, 0, 0);
    setRot(ch, "RightLeg", kneeR, 0, 0);
    setRot(ch, "LeftFoot", -kneeL * 0.4 + Math.sin(p) * 0.08 * w, 0, 0);
    setRot(ch, "RightFoot", -kneeR * 0.4 - Math.sin(p) * 0.08 * w, 0, 0);

    // arms: the rest pose is a T-pose and the two arm bones are mirrored, so
    // each arm has its own path from hanging down to reaching forward.
    // a = 0 hangs down, a = 1 reaches forward at shoulder height.
    var gesture = Math.sin(p * 2.4) * 0.14 * tw;
    var swingAmp = 0.42;
    armTo(ch, "L", -Math.sin(p) * swingAmp * w + gesture * 0.5);
    armTo(ch, "R", Math.sin(p) * swingAmp * w + gesture * 0.5 + rw * 1.15);
    setRot(ch, "LeftForeArm", -0.22 - Math.abs(Math.sin(p)) * 0.18 * w, 0, -0.12);
    setRot(ch, "RightForeArm", -0.22 - rw * 0.25, 0, 0.12);
    setRot(ch, "RightHand", -rw * 0.2, 0, 0.05);
  }

  return { load: load, make: make, pose: pose, get loaded() { return !!proto; } };
})();

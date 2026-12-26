// ═══════════════════════════════════════════════════════════════════════
//  Mesh Saliency Study, version 2: one task per page
//  Pages: free.html (free viewing), object.html, describe.html, rating.html
//  Each page sets STUDY_TASK, then loads this file.
// ═══════════════════════════════════════════════════════════════════════

// ── SETTINGS (change things here) ──────────────────────────────────────
var SUBMISSION_API_URL = 'https://mesh-saliency-study.vercel.app/api/submit';
var STUDY_VERSION = 'v2';
var MODEL_DIR = '../models/';               // the OBJ files of the old study
var REPO_TREE_URL = 'https://api.github.com/repos/ysoni2-art/mesh-saliency-study/git/trees/main?recursive=1';

// Objects shown to every person (in an order that puts the least-answered first).
// To add a downloaded model: put the .obj in models/, add it to OBJ_MODELS below, and add its key here.
var SHAPE_KEYS = ['human','mug','chair','bottle','antler_head','abstract','hand_chair','fancy_lamp','diamond','earring'];

// Camera views shown side by side. Change the list to change the views, or add ?views=left,front,right,top to the page link.
var DEFAULT_VIEWS = ['left','front','top'];
var VIEW_DEFS = {
  front: { label:'Front', dir:[0, 0, 1] },
  left:  { label:'Left',  dir:[-1, 0, 0] },
  right: { label:'Right', dir:[1, 0, 0] },
  // from above and to the side, looking down at the object: 40 degrees up, 45 degrees round to the right
  top:   { label:'Top (angled)', dir:[Math.sin(Math.PI/4)*Math.cos(40*Math.PI/180), Math.sin(40*Math.PI/180), Math.cos(Math.PI/4)*Math.cos(40*Math.PI/180)] }
};

var TASKS = {
  free:     { title:'Free viewing', button:'Done with this object',
              instructions:'Look at the object in any way you like. Click on the views to uncover parts of the shape and explore it. When you have seen enough, press the button below.' },
  object:   { title:'What is the object?', button:'Submit my answer',
              instructions:'Click on the views to uncover parts of the shape, then answer the question. Click as much as you need, but not more than you need to answer the question.' },
  describe: { title:'Describe the object', button:'Submit my answer',
              instructions:'Click on the views to uncover parts of the shape, then answer the question. Click as much as you need, but not more than you need to answer the question.' },
  rating:   { title:'How aesthetic is the object?', button:'Submit my answer',
              instructions:'Click on the views to uncover parts of the shape, then answer the question. Click as much as you need, but not more than you need to answer the question.' }
};

var CANVAS_W = 480, CANVAS_H = 360;
var BUBBLE_R = 40;              // radius of each uncovered circle, in pixels
var COVER_COLOR = '#3a3a3a';    // solid gray cover: the shape cannot be seen before clicking
var ZOOM_MULTIPLIER = 1.35;     // camera distance = object size x this

// ── page options from the link ─────────────────────────────────────────
var PARAMS = new URLSearchParams(location.search);
var TEST_MODE = PARAMS.get('test') === '1';     // ?test=1 : nothing is saved (for checking the pages)
// Angled left view: 60 degrees round to the left and 15 degrees up (a perfectly left view can show only flat rectangles).
// Chosen per object by comparing both left views (Prof. Lau, Dec 25): the angled view shows the overall shape better for
// these objects. Only the diamond keeps the original left view (its side shows the cut best). Bottle: angled view looks like a
// water/coke bottle, as intended (the original left view looked like a gas can).
var ANGLED_LEFT = [-Math.sin(60*Math.PI/180)*Math.cos(15*Math.PI/180), Math.sin(15*Math.PI/180), Math.cos(60*Math.PI/180)*Math.cos(15*Math.PI/180)];
var VIEW_OVERRIDES = {};
['human','mug','chair','bottle','antler_head','abstract','hand_chair','fancy_lamp','earring'].forEach(function(k){ VIEW_OVERRIDES[k] = { left: ANGLED_LEFT }; });
function viewDir(v, shape){ var o = VIEW_OVERRIDES[shape]; return (o && o[v]) || VIEW_DEFS[v].dir; }
var VIEWS = (PARAMS.get('views') || DEFAULT_VIEWS.join(',')).split(',').filter(function(v){ return VIEW_DEFS[v]; });
if(!VIEWS.length) VIEWS = DEFAULT_VIEWS.slice();
var TASK = (typeof STUDY_TASK !== 'undefined' && TASKS[STUDY_TASK]) ? STUDY_TASK : 'free';
var SESSION_ID = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);   // anonymous, one per visit

// ═══════════════════════════════════════════════════════════════════════
//  PAGE LAYOUT
// ═══════════════════════════════════════════════════════════════════════
(function buildPage(){
  var t = TASKS[TASK];
  var q = '';
  if(TASK === 'object') q =
    '<div class="question-block"><label class="question-label" for="q-object">What is the object (for example, car, phone, etc.)?</label>' +
    '<input type="text" id="q-object" class="question-input-small" placeholder="Your answer"></div>';
  else if(TASK === 'describe') q =
    '<div class="question-block"><label class="question-label" for="q-describe">Describe the object in words (type as many as you can).</label>' +
    '<textarea id="q-describe" class="question-input-large" placeholder="Your answer"></textarea></div>';
  else if(TASK === 'rating') q =
    '<div class="question-block"><label class="question-label">How aesthetic do you think the object is? Give a rating between 1 and 5 (the higher, the more aesthetic).</label>' +
    '<div class="rating-group" id="q-rating">' + [1,2,3,4,5].map(function(v){ return '<button type="button" class="rating-btn" data-value="'+v+'">'+v+'</button>'; }).join('') + '</div></div>';
  var panels = VIEWS.map(function(v){
    return '<div class="view-panel"><div class="view-label">' + VIEW_DEFS[v].label + '</div>' +
      '<div class="click-counter" id="count-' + v + '">0 clicks</div><div class="canvas-wrapper">' +
      '<canvas class="view-canvas" id="canvas-' + v + '"></canvas><canvas class="bubble-canvas" id="bubble-' + v + '"></canvas></div></div>';
  }).join('');
  document.body.innerHTML =
    (TEST_MODE ? '<div id="test-banner">TEST MODE: answers are not saved</div>' : '') +
    '<div id="task-bar"><h2>Mesh Saliency Study: ' + t.title + '</h2>' +
    '<p>The views start fully covered. Click on a view to uncover parts of the shape.</p></div>' +
    '<div id="status-bar">Loading...</div>' +
    '<div id="progress-bar"><div id="progress-text"></div><div id="progress-track"><div id="progress-fill"></div></div></div>' +
    '<div id="done-screen"><h2>Thank you, you have finished all the objects!</h2><p>Your responses have been saved. You can close this page now.</p></div>' +
    '<div id="attention-screen"><p class="question-label">Please type the word &quot;test&quot; in the box below, then click Next.</p>' +
    '<input id="attention-input" class="question-input" type="text" autocomplete="off" placeholder="Type here">' +
    '<div><button id="attention-next">Next</button></div></div>' +
    '<div id="instructions-bar">' + t.instructions + '</div>' +
    (q ? '<div id="participant-bar">' + q + '</div>' : '') +
    '<div id="views-grid" class="views-' + VIEWS.length + '">' + panels + '</div>' +
    '<div id="bottom-bar"><button id="submit-btn">' + t.button + '</button>' +
    '<div id="total-clicks">Total clicks: 0</div></div>';
  document.title = 'Mesh Saliency Study: ' + t.title;
})();

var currentRating = null;
function setRating(val){
  currentRating = val;
  document.querySelectorAll('.rating-btn').forEach(function(b){
    b.classList.toggle('selected', parseInt(b.getAttribute('data-value'), 10) === val);
  });
}
document.querySelectorAll('.rating-btn').forEach(function(btn){
  btn.addEventListener('click', function(){ setRating(parseInt(btn.getAttribute('data-value'), 10)); });
});
document.getElementById('submit-btn').addEventListener('click', saveData);

// ═══════════════════════════════════════════════════════════════════════
//  STATE
// ═══════════════════════════════════════════════════════════════════════
var allClicks = [], clicksPerView = {}, snapshots = {};
var totalClicks = 0, totalHits = 0;
var modelLoaded = false, meshObject = null, currentShape = null, currentObjName = null, currentModelSource = null;
var shownAt = 0, firstClickAt = 0;
VIEWS.forEach(function(v){ clicksPerView[v] = []; });

// ═══════════════════════════════════════════════════════════════════════
//  SESSION PLAN: every person sees every object once, least-answered first
// ═══════════════════════════════════════════════════════════════════════
var liveCounts = null;
function loadLiveCounts(){
  var timeout = new Promise(function(_, reject){ setTimeout(function(){ reject(new Error('timeout')); }, 4000); });
  return Promise.race([fetch(REPO_TREE_URL).then(function(r){ if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }), timeout])
    .then(function(tree){
      var c = {}; SHAPE_KEYS.forEach(function(s){ c[s] = 0; });
      var re = new RegExp('^submissions_' + STUDY_VERSION + '/' + TASK + '/([^/]+)/[^/]+\\.json$');
      (tree.tree || []).forEach(function(it){ var m = re.exec(it.path || ''); if(m && c.hasOwnProperty(m[1])) c[m[1]]++; });
      liveCounts = c;
    }).catch(function(e){ console.warn('Live counts not available; using a random order.', e); });
}
function priorityWeight(n){ return 1 / Math.pow((n || 0) + 1, 2); }
function buildSessionPlan(){
  var remaining = SHAPE_KEYS.slice(), plan = [];
  while(remaining.length){
    var total = 0, w = remaining.map(function(s){ var x = liveCounts ? priorityWeight(liveCounts[s]) : 1; total += x; return x; });
    var r = Math.random() * total, i = 0;
    for(; i < w.length - 1; i++){ r -= w[i]; if(r <= 0) break; }
    plan.push(remaining.splice(i, 1)[0]);
  }
  return plan;
}
var sessionPlan = [], sessionIndex = 0, isSubmitting = false;

function updateProgress(){
  var total = sessionPlan.length || SHAPE_KEYS.length, done = Math.min(sessionIndex, total);
  document.getElementById('progress-text').innerHTML =
    (done < total ? 'Object <b>' + (done + 1) + '</b> of <b>' + total + '</b> · ' : '') + done + ' of ' + total + ' done';
  document.getElementById('progress-fill').style.width = (done / total * 100) + '%';
}
function showDoneScreen(){
  ['instructions-bar','participant-bar','views-grid','bottom-bar'].forEach(function(id){
    var el = document.getElementById(id); if(el) el.style.display = 'none';
  });
  document.getElementById('done-screen').style.display = 'block';
  document.getElementById('status-bar').textContent = 'All objects completed. Thank you!';
  updateProgress();
}
function startNewRound(){
  isSubmitting = false;
  document.getElementById('submit-btn').disabled = false;
  if(sessionIndex >= sessionPlan.length){ showDoneScreen(); return; }
  var a = document.getElementById('q-object'); if(a) a.value = '';
  var b = document.getElementById('q-describe'); if(b) b.value = '';
  setRating(null);
  updateProgress();
  loadModel(sessionPlan[sessionIndex]);
}
// ── attention check: after ATTENTION_AFTER objects, ask the person to type "test" ──
var ATTENTION_AFTER = 5;
var attentionCheck = null;   // saved inside answers of every later submission (and linked by sessionId)
var STUDY_PARTS = ['instructions-bar','participant-bar','views-grid','bottom-bar'];
function showAttentionCheck(){
  STUDY_PARTS.forEach(function(id){ var el = document.getElementById(id); if(el) el.style.display = 'none'; });
  var box = document.getElementById('attention-screen'), inp = document.getElementById('attention-input');
  inp.value = ''; box.style.display = 'block'; inp.focus();
  document.getElementById('status-bar').textContent = 'One short question before the next object.';
  var t0 = Date.now();
  document.getElementById('attention-next').onclick = function(){
    var typed = inp.value;
    attentionCheck = { afterObject: ATTENTION_AFTER, typed: typed,
                       passed: typed.trim().toLowerCase() === 'test', msTaken: Date.now() - t0 };
    box.style.display = 'none';
    STUDY_PARTS.forEach(function(id){ var el = document.getElementById(id); if(el) el.style.display = ''; });
    startNewRound();
  };
}
function finishRound(){
  sessionIndex++; updateProgress();
  if(sessionIndex === ATTENTION_AFTER && sessionIndex < sessionPlan.length && !attentionCheck){ setTimeout(showAttentionCheck, 1200); return; }
  setTimeout(startNewRound, 1200);
}

// ═══════════════════════════════════════════════════════════════════════
//  THREE.JS SCENE (same lights and material as the first study)
// ═══════════════════════════════════════════════════════════════════════
var scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2a2a);
scene.add(new THREE.AmbientLight(0xffffff, 0.65));
var dl1 = new THREE.DirectionalLight(0xffffff, 1.0); dl1.position.set(5,5,5); scene.add(dl1);
var dl2 = new THREE.DirectionalLight(0xffffff, 0.4); dl2.position.set(-5,-3,-5); scene.add(dl2);

var renderers = {}, cameras = {}, modelSize = 2;
VIEWS.forEach(function(v){
  var canvas = document.getElementById('canvas-' + v);
  canvas.width = CANVAS_W; canvas.height = CANVAS_H;
  var r = new THREE.WebGLRenderer({ canvas:canvas, antialias:true, preserveDrawingBuffer:true });
  r.setSize(CANVAS_W, CANVAS_H, false);
  renderers[v] = r;
  cameras[v] = new THREE.PerspectiveCamera(50, CANVAS_W / CANVAS_H, 0.01, 2000);
  var bub = document.getElementById('bubble-' + v); bub.width = CANVAS_W; bub.height = CANVAS_H;
});
function positionCameras(shape){
  var dist = modelSize * ZOOM_MULTIPLIER;
  VIEWS.forEach(function(v){
    var d = viewDir(v, shape), cam = cameras[v];
    cam.position.set(d[0]*dist, d[1]*dist, d[2]*dist);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
  });
}

// ── cover and uncovered circles ─────────────────────────────────────────
function drawCover(ctx){ ctx.fillStyle = COVER_COLOR; ctx.fillRect(0, 0, CANVAS_W, CANVAS_H); }
function captureSnapshot(v){
  renderers[v].render(scene, cameras[v]);
  var off = document.createElement('canvas'); off.width = CANVAS_W; off.height = CANVAS_H;
  off.getContext('2d').drawImage(document.getElementById('canvas-' + v), 0, 0);
  snapshots[v] = off;
}
function drawBubbleAt(ctx, x, y, v){
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, BUBBLE_R, 0, Math.PI*2); ctx.clip();
  ctx.drawImage(snapshots[v], 0, 0); ctx.restore();
}
function redrawView(v){
  var ctx = document.getElementById('bubble-' + v).getContext('2d');
  drawCover(ctx);
  clicksPerView[v].forEach(function(c){ drawBubbleAt(ctx, c.x, c.y, v); });
}

// ── which point of the shape was clicked ────────────────────────────────
var raycaster = new THREE.Raycaster();
function raycastClick(v, cx, cy){
  raycaster.setFromCamera(new THREE.Vector2((cx/CANVAS_W)*2-1, -(cy/CANVAS_H)*2+1), cameras[v]);
  var meshes = []; if(meshObject) meshObject.traverse(function(c){ if(c.isMesh) meshes.push(c); });
  var hits = raycaster.intersectObjects(meshes, false);
  if(!hits.length) return null;
  return { point:hits[0].point.clone(), faceIndex:hits[0].faceIndex, meshName:hits[0].object.name || 'mesh' };
}

// ═══════════════════════════════════════════════════════════════════════
//  SHAPES (copied unchanged from the first study's page)
// ═══════════════════════════════════════════════════════════════════════
var MAT_DEFAULT = new THREE.MeshPhongMaterial({ color:0x7a9abf, specular:0x223344, shininess:60 });

function makeMesh(geo, name){
  geo = geo.toNonIndexed();
  geo.computeVertexNormals();
  var m = new THREE.Mesh(geo, MAT_DEFAULT.clone());
  m.name = name;
  return m;
}

function buildHuman(){
  var g = new THREE.Group();

  // Add a mesh to the human group.
  function add(geo, name, x, y, z, sx, sy, sz){
    var m = makeMesh(geo, name);
    m.position.set(x, y, z);
    if(sx !== undefined) m.scale.set(sx, sy, sz);
    g.add(m);
    return m;
  }

  // Add a limb exactly between two points.
  // This prevents gaps between shoulders, elbows, wrists, hips, knees and ankles.
  function addLimb(name, a, b, radiusTop, radiusBottom){
    var direction = new THREE.Vector3().subVectors(b, a);
    var length = direction.length();

    var geo = new THREE.CylinderGeometry(
      radiusTop, radiusBottom, length, 20, 1, false
    );

    var m = makeMesh(geo, name);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.normalize()
    );

    g.add(m);
    return m;
  }

  // -------------------------
  // Main body
  // -------------------------
  add(
    new THREE.SphereGeometry(1, 32, 24),
    'torso',
    0, 0.52, 0,
    0.32, 0.50, 0.20
  );

  add(
    new THREE.SphereGeometry(1, 28, 20),
    'pelvis',
    0, 0.12, 0,
    0.28, 0.20, 0.19
  );

  // Neck and head
  add(
    new THREE.CylinderGeometry(0.075, 0.08, 0.12, 20),
    'neck',
    0, 0.98, 0
  );

  add(
    new THREE.SphereGeometry(1, 32, 24),
    'head',
    0, 1.20, 0,
    0.20, 0.23, 0.19
  );

  // -------------------------
  // Shoulders and arms
  // -------------------------
  var shoulderL = new THREE.Vector3(-0.27, 0.80, 0);
  var elbowL    = new THREE.Vector3(-0.43, 0.54, 0);
  var wristL    = new THREE.Vector3(-0.52, 0.27, 0);

  var shoulderR = new THREE.Vector3( 0.27, 0.80, 0);
  var elbowR    = new THREE.Vector3( 0.43, 0.54, 0);
  var wristR    = new THREE.Vector3( 0.52, 0.27, 0);

  // Shoulder joints make the arms visually connected to the torso.
  add(new THREE.SphereGeometry(0.105, 20, 16),
      'l_shoulder', shoulderL.x, shoulderL.y, shoulderL.z);
  add(new THREE.SphereGeometry(0.105, 20, 16),
      'r_shoulder', shoulderR.x, shoulderR.y, shoulderR.z);

  addLimb('l_upper_arm', shoulderL, elbowL, 0.075, 0.065);
  addLimb('l_lower_arm', elbowL, wristL, 0.062, 0.050);
  addLimb('r_upper_arm', shoulderR, elbowR, 0.075, 0.065);
  addLimb('r_lower_arm', elbowR, wristR, 0.062, 0.050);

  // Elbows and wrists.
  add(new THREE.SphereGeometry(0.068, 18, 14),
      'l_elbow', elbowL.x, elbowL.y, elbowL.z);
  add(new THREE.SphereGeometry(0.068, 18, 14),
      'r_elbow', elbowR.x, elbowR.y, elbowR.z);
  add(new THREE.SphereGeometry(0.055, 18, 14),
      'l_wrist', wristL.x, wristL.y, wristL.z);
  add(new THREE.SphereGeometry(0.055, 18, 14),
      'r_wrist', wristR.x, wristR.y, wristR.z);

  // Hands: palm + three simple finger shapes.
  // These are attached to the wrist rather than floating beside the arm.
  function addHand(side, wrist){
    var s = side === 'l' ? -1 : 1;

    add(
      new THREE.SphereGeometry(1, 20, 16),
      side + '_palm',
      wrist.x + s * 0.025,
      wrist.y - 0.075,
      0,
      0.075, 0.105, 0.065
    );

    // Three short fingers pointing downward.
    [-0.045, 0, 0.045].forEach(function(offset, i){
      addLimb(
        side + '_finger_' + i,
        new THREE.Vector3(wrist.x + s * 0.025 + offset * s, wrist.y - 0.12, 0),
        new THREE.Vector3(wrist.x + s * 0.025 + offset * s, wrist.y - 0.18, 0),
        0.018, 0.014
      );
    });
  }

  addHand('l', wristL);
  addHand('r', wristR);

  // -------------------------
  // Legs
  // -------------------------
  var hipL   = new THREE.Vector3(-0.13, 0.02, 0);
  var kneeL  = new THREE.Vector3(-0.13, -0.36, 0);
  var ankleL = new THREE.Vector3(-0.13, -0.72, 0);

  var hipR   = new THREE.Vector3( 0.13, 0.02, 0);
  var kneeR  = new THREE.Vector3( 0.13, -0.36, 0);
  var ankleR = new THREE.Vector3( 0.13, -0.72, 0);

  add(new THREE.SphereGeometry(0.10, 20, 16),
      'l_hip', hipL.x, hipL.y, hipL.z);
  add(new THREE.SphereGeometry(0.10, 20, 16),
      'r_hip', hipR.x, hipR.y, hipR.z);

  addLimb('l_thigh', hipL, kneeL, 0.095, 0.080);
  addLimb('l_shin', kneeL, ankleL, 0.075, 0.055);
  addLimb('r_thigh', hipR, kneeR, 0.095, 0.080);
  addLimb('r_shin', kneeR, ankleR, 0.075, 0.055);

  add(new THREE.SphereGeometry(0.075, 18, 14),
      'l_knee', kneeL.x, kneeL.y, kneeL.z);
  add(new THREE.SphereGeometry(0.075, 18, 14),
      'r_knee', kneeR.x, kneeR.y, kneeR.z);

  add(new THREE.SphereGeometry(0.06, 18, 14),
      'l_ankle', ankleL.x, ankleL.y, ankleL.z);
  add(new THREE.SphereGeometry(0.06, 18, 14),
      'r_ankle', ankleR.x, ankleR.y, ankleR.z);

  // Feet are attached directly to the ankles.
  add(
    new THREE.BoxGeometry(0.16, 0.10, 0.28),
    'l_foot',
    -0.13, -0.79, 0.055
  );

  add(
    new THREE.BoxGeometry(0.16, 0.10, 0.28),
    'r_foot',
     0.13, -0.79, 0.055
  );

  return g;
}

function buildMug(){
  var g = new THREE.Group();
  var topR = 0.30, botR = 0.25, height = 0.70;

  var bodyGeo = new THREE.CylinderGeometry(topR, botR, height, 48, 1, true);
  g.add(makeMesh(bodyGeo,'cup_body'));

  var botGeo = new THREE.CircleGeometry(botR, 48);
  var bot = makeMesh(botGeo,'cup_bottom');
  bot.rotation.x = -Math.PI/2; bot.position.y = -height/2; g.add(bot);

  var rimGeo = new THREE.TorusGeometry(topR, 0.025, 10, 48);
  var rim = makeMesh(rimGeo,'rim');
  rim.position.y = height/2; g.add(rim);

  function radiusAtY(y){
    var t = (y + height/2) / height;
    return botR + (topR - botR) * t;
  }

  var yTop = 0.16, yBot = -0.16;
  var rTop = radiusAtY(yTop), rBot = radiusAtY(yBot);

  var p0 = new THREE.Vector3(rTop * 0.85, yTop, 0);
  var p1 = new THREE.Vector3(rTop + 0.24, yTop + 0.04, 0);
  var p2 = new THREE.Vector3(rBot + 0.24, yBot - 0.04, 0);
  var p3 = new THREE.Vector3(rBot * 0.85, yBot, 0);
  var curve = new THREE.CatmullRomCurve3([p0,p1,p2,p3]);
  var handleGeo = new THREE.TubeGeometry(curve, 32, 0.042, 14, false);
  g.add(makeMesh(handleGeo,'handle'));

  return g;
}

function buildChair(){
  var g = new THREE.Group();
  function add(geo,name,x,y,z){ var m=makeMesh(geo,name); m.position.set(x,y,z); g.add(m); }
  add(new THREE.BoxGeometry(0.70,0.06,0.65),'seat', 0, 0, 0);
  add(new THREE.BoxGeometry(0.64,0.06,0.60),'cushion',0,0.05,0);
  add(new THREE.BoxGeometry(0.70,0.70,0.06),'backrest',0,0.38,-0.30);
  add(new THREE.BoxGeometry(0.70,0.06,0.06),'top_rail',0,0.72,-0.30);
  var legGeo=new THREE.CylinderGeometry(0.04,0.04,0.60,12);
  add(legGeo,'leg_fl', 0.28,-0.33, 0.27);
  add(legGeo,'leg_fr',-0.28,-0.33, 0.27);
  add(legGeo,'leg_bl', 0.28,-0.33,-0.27);
  add(legGeo,'leg_br',-0.28,-0.33,-0.27);
  add(new THREE.BoxGeometry(0.06,0.06,0.55),'armrest_l', 0.38,0.25, 0.03);
  add(new THREE.BoxGeometry(0.06,0.06,0.55),'armrest_r',-0.38,0.25, 0.03);
  add(new THREE.CylinderGeometry(0.03,0.03,0.22,10),'arm_sup_l', 0.38,0.13, 0.22);
  add(new THREE.CylinderGeometry(0.03,0.03,0.22,10),'arm_sup_r',-0.38,0.13, 0.22);
  return g;
}

function buildBottle(){
  var g = new THREE.Group();

  var bodyR = 0.24, bodyH = 0.55;
  var neckR = 0.08, neckH = 0.18;
  var capR  = 0.09, capH  = 0.06;

  var bodyGeo = new THREE.CylinderGeometry(bodyR, bodyR*0.92, bodyH, 32);
  g.add(makeMesh(bodyGeo, 'bottle_body'));

  var shoulderGeo = new THREE.CylinderGeometry(neckR, bodyR, 0.12, 32);
  var shoulder = makeMesh(shoulderGeo, 'shoulder');
  shoulder.position.y = bodyH/2 + 0.06;
  g.add(shoulder);

  var neckGeo = new THREE.CylinderGeometry(neckR, neckR, neckH, 24);
  var neck = makeMesh(neckGeo, 'neck');
  neck.position.y = bodyH/2 + 0.12 + neckH/2;
  g.add(neck);

  var capGeo = new THREE.CylinderGeometry(capR, capR, capH, 24);
  var cap = makeMesh(capGeo, 'cap');
  cap.position.y = bodyH/2 + 0.12 + neckH + capH/2;
  g.add(cap);

  var bottomGeo = new THREE.CircleGeometry(bodyR*0.92, 32);
  var bottom = makeMesh(bottomGeo, 'bottle_bottom');
  bottom.rotation.x = -Math.PI/2;
  bottom.position.y = -bodyH/2;
  g.add(bottom);

  return g;
}
// ═══════════ OBJ MODELS (from models/ folder) ═══════════
var OBJ_MODELS = {
  antler_head: MODEL_DIR + '0011_geometry.obj',
  abstract:    MODEL_DIR + '0026_geometry.obj',
  hand_chair:  MODEL_DIR + '0029_club_chair.obj',
  lamp:        MODEL_DIR + '0056_table_lamp.obj',
  fancy_lamp:  MODEL_DIR + 'lamp_003.obj'   // from Prof. Lau, replaces the simple table lamp
};
var OBJ_TARGET_SIZE = 1.6;
// tall models with a big shade close to the camera need the camera a little further away to fit in the view
var EXTRA_ZOOM_OUT = { fancy_lamp: 1.2 };
var objCache = {};

function parseOBJ(text){
  var v = [], tri = [];
  var lines = text.split(/\r?\n/);
  for(var i = 0; i < lines.length; i++){
    var l = lines[i];
    if(l.charAt(0) === 'v' && l.charAt(1) === ' '){
      var p = l.trim().split(/\s+/);
      v.push(parseFloat(p[1]), parseFloat(p[2]), parseFloat(p[3]));
    } else if(l.charAt(0) === 'f' && l.charAt(1) === ' '){
      var q = l.trim().split(/\s+/).slice(1).map(function(t){
        var n = parseInt(t.split('/')[0], 10);
        return n < 0 ? v.length/3 + n : n - 1;
      });
      for(var k = 1; k < q.length - 1; k++){
        [q[0], q[k], q[k+1]].forEach(function(ix){
          tri.push(v[ix*3], v[ix*3+1], v[ix*3+2]);
        });
      }
    }
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri), 3));
  return geo;
}

function normalizeGeometry(geo){
  geo.computeBoundingBox();
  var box = geo.boundingBox;
  var c = box.getCenter(new THREE.Vector3());
  var s = box.getSize(new THREE.Vector3());
  var scale = OBJ_TARGET_SIZE / Math.max(s.x, s.y, s.z);
  geo.translate(-c.x, -c.y, -c.z);
  geo.scale(scale, scale, scale);
}

function buildOBJModel(name){
  var g = new THREE.Group();
  g.add(makeMesh(objCache[name].clone(), name));
  return g;
}

// Returns a Promise<THREE.Group> for either a procedural or an OBJ shape
function getModelGroup(name){
  if(!OBJ_MODELS[name]) return Promise.resolve(BUILDERS[name]());
  if(objCache[name])    return Promise.resolve(buildOBJModel(name));
  return fetch(OBJ_MODELS[name])
    .then(function(r){
      if(!r.ok) throw new Error('HTTP ' + r.status + ' for ' + OBJ_MODELS[name]);
      return r.text();
    })
    .then(function(text){
      var geo = parseOBJ(text);
      normalizeGeometry(geo);
      objCache[name] = geo;
      return buildOBJModel(name);
    });
}
var BUILDERS = {
  human:    buildHuman,
  mug:      buildMug,
  chair:    buildChair,
  bottle: buildBottle
};

// ── new shapes for version 2 ────────────────────────────────────────────
// A round brilliant-cut diamond: flat facets (crown, table, girdle, pavilion).
function diamondGeometry(r){
  var pts = [
    new THREE.Vector2(0.0001, -0.86*r),   // culet (bottom point)
    new THREE.Vector2(r, -0.04*r),        // pavilion up to the girdle
    new THREE.Vector2(r, 0.04*r),         // girdle
    new THREE.Vector2(0.78*r, 0.22*r),    // lower crown
    new THREE.Vector2(0.56*r, 0.32*r),    // upper crown (star facets)
    new THREE.Vector2(0.0001, 0.32*r)     // table (flat top)
  ];
  return new THREE.LatheGeometry(pts, 16);
}
function buildDiamond(){
  var g = new THREE.Group();
  var m = makeMesh(diamondGeometry(0.5), 'diamond');
  m.rotation.x = 0.35;                    // tilted a little, so the views show both the top and the pavilion
  g.add(m);
  return g;
}
// A drop earring: hook, small bead, link, a frame ring and a hanging diamond.
function buildEarring(){
  var g = new THREE.Group();
  var hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.55, 0), new THREE.Vector3(0.05, 0.75, 0), new THREE.Vector3(0.2, 0.82, 0),
    new THREE.Vector3(0.33, 0.7, 0), new THREE.Vector3(0.3, 0.5, 0), new THREE.Vector3(0.24, 0.38, 0)]);
  g.add(makeMesh(new THREE.TubeGeometry(hookCurve, 40, 0.018, 8, false), 'hook'));
  var bead = makeMesh(new THREE.SphereGeometry(0.06, 20, 14), 'bead'); bead.position.set(0, 0.5, 0); g.add(bead);
  var link = makeMesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 10), 'link'); link.position.set(0, 0.36, 0); g.add(link);
  var stud = makeMesh(diamondGeometry(0.07), 'small_stone'); stud.position.set(0, 0.25, 0); g.add(stud);
  var frame = makeMesh(new THREE.TorusGeometry(0.2, 0.025, 10, 40), 'frame'); frame.position.set(0, -0.02, 0); g.add(frame);
  var stone = makeMesh(diamondGeometry(0.17), 'drop_stone'); stone.rotation.x = Math.PI/2; stone.position.set(0, -0.02, 0); g.add(stone);
  var dropCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0,-0.22,0), new THREE.Vector3(0,-0.36,0)]);
  g.add(makeMesh(new THREE.TubeGeometry(dropCurve, 4, 0.015, 8, false), 'pin'));
  var pearl = makeMesh(new THREE.SphereGeometry(0.09, 24, 18), 'pearl'); pearl.position.set(0, -0.44, 0); pearl.scale.set(1, 1.2, 1); g.add(pearl);
  return g;
}
BUILDERS.diamond = buildDiamond;
BUILDERS.earring = buildEarring;

// ═══════════════════════════════════════════════════════════════════════
//  LOAD ONE OBJECT
// ═══════════════════════════════════════════════════════════════════════
var loadToken = 0;
function loadModel(shapeName){
  var myToken = ++loadToken;
  document.getElementById('status-bar').textContent = 'Loading the next object...';
  if(meshObject) scene.remove(meshObject);
  meshObject = null; modelLoaded = false;
  getModelGroup(shapeName).then(function(group){
    if(myToken !== loadToken) return;
    var box = new THREE.Box3().setFromObject(group);
    group.position.sub(box.getCenter(new THREE.Vector3()));
    var sz = box.getSize(new THREE.Vector3());
    modelSize = Math.max(sz.x, sz.y, sz.z) * (EXTRA_ZOOM_OUT[shapeName] || 1);
    meshObject = group; scene.add(meshObject);
    positionCameras(shapeName);
    currentShape = shapeName;
    currentObjName = shapeName + (OBJ_MODELS[shapeName] ? '_obj' : '_procedural');
    currentModelSource = OBJ_MODELS[shapeName] ? 'obj' : 'builtin';
    resetAll();
    modelLoaded = true;
    shownAt = Date.now(); firstClickAt = 0;
    document.getElementById('status-bar').textContent = 'Ready. The views are covered: click to uncover.';
  }).catch(function(err){
    console.error(err);
    if(myToken !== loadToken) return;
    document.getElementById('status-bar').textContent = 'Could not load this object, skipping it.';
    finishRound();
  });
}
function resetAll(){
  allClicks = []; totalClicks = 0; totalHits = 0;
  VIEWS.forEach(function(v){
    clicksPerView[v] = [];
    document.getElementById('count-' + v).textContent = '0 clicks';
    captureSnapshot(v); redrawView(v);
  });
  document.getElementById('total-clicks').textContent = 'Total clicks: 0';
}

// ═══════════════════════════════════════════════════════════════════════
//  CLICKS (saved in order, with time)
// ═══════════════════════════════════════════════════════════════════════
VIEWS.forEach(function(v){
  var bubble = document.getElementById('bubble-' + v);
  bubble.addEventListener('click', function(e){
    if(!modelLoaded || isSubmitting) return;
    var rect = bubble.getBoundingClientRect();
    var cx = (e.clientX - rect.left) * (CANVAS_W / rect.width);
    var cy = (e.clientY - rect.top) * (CANVAS_H / rect.height);
    var now = Date.now(); if(!firstClickAt) firstClickAt = now;
    var hit = raycastClick(v, cx, cy), hitInfo = null;
    if(hit){
      totalHits++;
      hitInfo = { meshName:hit.meshName, faceIndex:hit.faceIndex,
        point3d:{ x:+hit.point.x.toFixed(4), y:+hit.point.y.toFixed(4), z:+hit.point.z.toFixed(4) } };
    }
    var c = { order: allClicks.length + 1, view: v, x: Math.round(cx), y: Math.round(cy),
              timestamp: now, msSinceShown: now - shownAt, hit3d: hitInfo };
    allClicks.push(c); clicksPerView[v].push(c); totalClicks++;
    document.getElementById('count-' + v).textContent = clicksPerView[v].length + ' clicks';
    document.getElementById('total-clicks').textContent = 'Total clicks: ' + totalClicks;
    drawBubbleAt(bubble.getContext('2d'), cx, cy, v);
  });
});

// ═══════════════════════════════════════════════════════════════════════
//  SUBMIT
// ═══════════════════════════════════════════════════════════════════════
function saveData(){
  if(isSubmitting || !modelLoaded) return;
  if(!allClicks.length){ alert('Please click on the covered views to uncover the shape first.'); return; }
  var answers = { questionType: TASK, objectGuess: null, description: null, aestheticRating: null, attentionCheck: attentionCheck };
  if(TASK === 'object'){
    answers.objectGuess = document.getElementById('q-object').value.trim();
    if(!answers.objectGuess){ alert('Please answer the question: what is the object?'); return; }
  } else if(TASK === 'describe'){
    answers.description = document.getElementById('q-describe').value.trim();
    if(!answers.description){ alert('Please describe the object in words.'); return; }
  } else if(TASK === 'rating'){
    var sel = document.querySelector('.rating-btn.selected');
    answers.aestheticRating = sel ? parseInt(sel.getAttribute('data-value'), 10) : currentRating;
    if(!answers.aestheticRating){ alert('Please give a rating from 1 to 5.'); return; }
  }
  isSubmitting = true;
  document.getElementById('submit-btn').disabled = true;
  var now = Date.now();
  var data = {
    study: STUDY_VERSION, task: TASK, views: VIEWS, sessionId: SESSION_ID,
    objectIndex: sessionIndex + 1, objectsTotal: sessionPlan.length,
    timeOnObjectMs: now - shownAt, firstClickMs: firstClickAt ? firstClickAt - shownAt : null,
    modelSource: currentModelSource, shape: currentShape, objFile: currentObjName, customObjRepoPath: null,
    answers: answers, totalClicks: totalClicks, totalHits: totalHits, faceHits: {}, clicks: allClicks,
    submittedAt: new Date(now).toISOString()
  };
  if(TEST_MODE){
    console.log('TEST MODE, not saved:', data);
    window.lastTestSubmission = data;
    document.getElementById('status-bar').textContent = 'Test mode: this answer was not saved.';
    finishRound(); return;
  }
  document.getElementById('status-bar').textContent = 'Saving your response...';
  fetch(SUBMISSION_API_URL, { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(data) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(res){ if(!r.ok) throw new Error(res.error || ('HTTP ' + r.status)); return res; }); })
    .then(function(){ document.getElementById('status-bar').textContent = 'Response saved.'; finishRound(); })
    .catch(function(err){
      console.error(err);
      document.getElementById('status-bar').textContent = 'Saving failed (' + err.message + '). Please try again.';
      isSubmitting = false; document.getElementById('submit-btn').disabled = false;
    });
}

// ═══════════════════════════════════════════════════════════════════════
//  START
// ═══════════════════════════════════════════════════════════════════════
updateProgress();
loadLiveCounts().then(function(){ sessionPlan = buildSessionPlan(); startNewRound(); });

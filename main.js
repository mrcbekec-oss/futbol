import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// --- Game State ---
const state = {
    screen: 'main-menu',
    team: {
        name: 'ANTIGRAVITY',
        primary: '#00ff88',
        secondary: '#1a1a1a'
    },
    isPlaying: false,
    score: { home: 0, away: 0 },
    time: 0
};

// --- Three.js Setup ---
let scene, camera, renderer, clock;
let pitch, ball, players = { home: [], away: [] };
let lights = {};
let keys = {};
let activePlayer = null;

function initThree() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050505);
    scene.fog = new THREE.Fog(0x050505, 50, 150);

    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(40, 30, 0); // TV Camera Side View
    camera.lookAt(0, 0, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('game-container').appendChild(renderer.domElement);

    clock = new THREE.Clock();

    // Lights
    lights.ambient = new THREE.AmbientLight(0x404040, 1);
    scene.add(lights.ambient);

    lights.spot = new THREE.DirectionalLight(0x00ff88, 0.8);
    lights.spot.position.set(50, 100, 30);
    lights.spot.castShadow = true;
    lights.spot.shadow.mapSize.width = 2048;
    lights.spot.shadow.mapSize.height = 2048;
    scene.add(lights.spot);

    // Subtle Sky
    const skyGeo = new THREE.SphereGeometry(200, 32, 32);
    const skyMat = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, side: THREE.BackSide });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);

    createPitch();
    createBall();
    
    animate();
}

function createPitch() {
    // Grass
    const geometry = new THREE.PlaneGeometry(100, 70);
    const material = new THREE.MeshPhongMaterial({ 
        color: 0x1a4a1a, 
        side: THREE.DoubleSide
    });
    pitch = new THREE.Mesh(geometry, material);
    pitch.rotation.x = -Math.PI / 2;
    pitch.receiveShadow = true;
    scene.add(pitch);

    // Lines (simplified)
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const centerCircle = new THREE.Mesh(new THREE.RingGeometry(9.15, 9.3, 64), lineMat);
    centerCircle.rotation.x = -Math.PI / 2;
    centerCircle.position.y = 0.01;
    scene.add(centerCircle);

    // Goals (simple frames)
    const createGoal = (posX) => {
        const group = new THREE.Group();
        const postGeo = new THREE.BoxGeometry(0.5, 5, 0.5);
        const barGeo = new THREE.BoxGeometry(0.5, 0.5, 8);
        
        const leftPost = new THREE.Mesh(postGeo, lineMat);
        leftPost.position.set(0, 2.5, -4);
        
        const rightPost = new THREE.Mesh(postGeo, lineMat);
        rightPost.position.set(0, 2.5, 4);
        
        const bar = new THREE.Mesh(barGeo, lineMat);
        bar.position.set(0, 5, 0);
        
        group.add(leftPost, rightPost, bar);
        group.position.set(posX, 0, 0);
        scene.add(group);
    };

    createGoal(-50); // Home
    createGoal(50);  // Away
}

function createBall() {
    const geometry = new THREE.SphereGeometry(0.6, 32, 32);
    const material = new THREE.MeshPhongMaterial({ color: 0xffffff });
    ball = new THREE.Mesh(geometry, material);
    ball.position.set(0, 0.6, 0);
    ball.castShadow = true;
    scene.add(ball);
    
    ball.velocity = new THREE.Vector3(0, 0, 0);
}

function createPlayer(team, pos) {
    const group = new THREE.Group();
    
    // Body (Simplified 3D character)
    const torso = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1.5, 0.5),
        new THREE.MeshPhongMaterial({ color: team === 'home' ? state.team.primary : '#ff0055' })
    );
    torso.position.y = 1.75;
    group.add(torso);

    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.4, 16, 16),
        new THREE.MeshPhongMaterial({ color: 0xffdbac })
    );
    head.position.y = 2.8;
    group.add(head);

    const legs = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 0.5),
        new THREE.MeshPhongMaterial({ color: 0x111111 })
    );
    legs.position.y = 0.5;
    group.add(legs);

    group.position.copy(pos);
    group.castShadow = true;
    scene.add(group);
    
    return {
        mesh: group,
        velocity: new THREE.Vector3(0, 0, 0),
        team: team
    };
}

function spawnTeams() {
    // Clear existing
    players.home.forEach(p => scene.remove(p.mesh));
    players.away.forEach(p => scene.remove(p.mesh));
    players.home = [];
    players.away = [];

    // Simple 7v7 arrangement
    const homePositions = [
        new THREE.Vector3(-45, 0, 0),  // GK
        new THREE.Vector3(-30, 0, -10), new THREE.Vector3(-30, 0, 10), // DEF
        new THREE.Vector3(-15, 0, -5), new THREE.Vector3(-15, 0, 5),   // MID
        new THREE.Vector3(-5, 0, -12), new THREE.Vector3(-5, 0, 12)    // FWD
    ];

    const awayPositions = homePositions.map(p => new THREE.Vector3(-p.x, 0, p.z));

    homePositions.forEach(p => players.home.push(createPlayer('home', p)));
    awayPositions.forEach(p => players.away.push(createPlayer('away', p)));
    
    activePlayer = players.home[0];
}

function handleInput(delta) {
    if (!activePlayer) return;

    const speed = 12;
    const move = new THREE.Vector3(0, 0, 0);
    
    if (keys['w'] || keys['arrowup']) move.x += 1;
    if (keys['s'] || keys['arrowdown']) move.x -= 1;
    if (keys['a'] || keys['arrowleft']) move.z -= 1;
    if (keys['d'] || keys['arrowright']) move.z += 1;

    if (move.length() > 0) {
        move.normalize().multiplyScalar(speed * delta);
        activePlayer.mesh.position.add(move);
        activePlayer.mesh.rotation.y = Math.atan2(move.z, move.x);
    }

    // Ball interaction (Dribbling)
    const dist = activePlayer.mesh.position.distanceTo(ball.position);
    if (dist < 2) {
        const dir = new THREE.Vector3().subVectors(ball.position, activePlayer.mesh.position).normalize();
        ball.velocity.copy(dir.multiplyScalar(4));
        
        // Shoot
        if (keys[' ']) {
            ball.velocity.add(dir.multiplyScalar(30));
            ball.velocity.y = 5; // Kick upward
            keys[' '] = false; // Prevent multi-kick
        }
        
        // Pass (to nearest teammate)
        if (keys['e']) {
            const nearest = players.home.filter(p => p !== activePlayer).sort((a, b) => 
                a.mesh.position.distanceTo(activePlayer.mesh.position) - b.mesh.position.distanceTo(activePlayer.mesh.position)
            )[0];
            if (nearest) {
                const passDir = new THREE.Vector3().subVectors(nearest.mesh.position, ball.position).normalize();
                ball.velocity.copy(passDir.multiplyScalar(25));
            }
            keys['e'] = false;
        }
    }
}

function updateAI(delta) {
    players.away.forEach(p => {
        // Simple AI: Move towards the ball if it's in their half
        if (ball.position.x > -10) {
            const dir = new THREE.Vector3().subVectors(ball.position, p.mesh.position).normalize();
            p.mesh.position.add(dir.multiplyScalar(8 * delta));
            p.mesh.rotation.y = Math.atan2(dir.z, dir.x);
        }
    });
}

// --- Animation Loop ---
function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();

    if (state.isPlaying) {
        updatePhysics(delta);
        updateCamera();
    }

    renderer.render(scene, camera);
}

function updatePhysics(delta) {
    handleInput(delta);
    updateAI(delta);

    // Ball Physics
    ball.position.add(ball.velocity.clone().multiplyScalar(delta));
    ball.velocity.y -= 9.8 * delta; // Gravity
    if (ball.position.y < 0.6) {
        ball.position.y = 0.6;
        ball.velocity.y *= -0.5; // Bounce
    }
    ball.velocity.x *= 0.99; // Friction
    ball.velocity.z *= 0.99;

    // Bound check & Score
    if (Math.abs(ball.position.x) > 50) {
        if (Math.abs(ball.position.z) < 4) {
            // GOAL!
            scoreGoal(ball.position.x > 0 ? 'home' : 'away');
            resetBall();
        } else {
            ball.velocity.x *= -0.5;
        }
    }
    if (Math.abs(ball.position.z) > 35) ball.velocity.z *= -0.5;
}

function scoreGoal(who) {
    state.score[who]++;
    document.getElementById(`${who}-score`).innerText = state.score[who];
    // Simple celebration
    console.log("GOAL! ", who);
}

function resetBall() {
    ball.position.set(0, 0.6, 0);
    ball.velocity.set(0, 0, 0);
}

function updateCamera() {
    if (!activePlayer) return;
    // Dynamic follow camera
    const offX = 30;
    const offY = 35;
    const targetPos = new THREE.Vector3(
        activePlayer.mesh.position.x + offX, 
        offY, 
        activePlayer.mesh.position.z
    );
    
    camera.position.lerp(targetPos, 0.05);
    camera.lookAt(activePlayer.mesh.position);
}

// --- UI Logic ---
window.showScreen = (id) => {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    state.screen = id;
};

window.saveTeam = () => {
    state.team.name = document.getElementById('team-name').value || 'ANTIGRAVITY';
    state.team.primary = document.getElementById('primary-color').value;
    state.team.secondary = document.getElementById('secondary-color').value;
    
    document.getElementById('home-name').innerText = state.team.name;
    showScreen('main-menu');
};

window.startGame = () => {
    showScreen('hud');
    state.isPlaying = true;
    spawnTeams();
};

// --- Input Handling ---
window.addEventListener('keydown', (e) => keys[e.key.toLowerCase()] = true);
window.addEventListener('keyup', (e) => keys[e.key.toLowerCase()] = false);

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Initialize
initThree();

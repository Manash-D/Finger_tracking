import {
    FilesetResolver,
    HandLandmarker
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs";

const video = document.getElementById("webcam");
const canvas = document.getElementById("canvas");
const drawingCanvas = document.getElementById("drawingCanvas");
const drawingCtx = drawingCanvas.getContext("2d");

let Semoji;



function showSelection() {

    Semoji = document.getElementById("emoji").value;

    TIPS[8] = Semoji;

    console.log("Selected emoji:", Semoji);
    console.log("TIPS object:", TIPS);
}

let handLandmarker;
const prev = {};                            // last position per fingertip
const TIPS = { 8: "❤️" }; // fingertip -> emoji
const SIZE = 28;                                  // emoji size (px)
const SPACING = 28;                               // distance between stamps (px)

async function startCamera() {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    video.srcObject = stream;
    await video.play();
    canvas.width = drawingCanvas.width = video.videoWidth;
    canvas.height = drawingCanvas.height = video.videoHeight;
}

async function createHandLandmarker() {
    const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm"
    );
    handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
        },
        runningMode: "VIDEO",
        numHands: 2
    });
    detectHands();
}

function stamp(emoji, x, y) {
    drawingCtx.save();
    drawingCtx.translate(x, y);
    drawingCtx.scale(-1, 1);                      // canvas is mirrored by CSS, so un-mirror emoji
    drawingCtx.fillText(emoji, 0, 0);
    drawingCtx.restore();
}

const d = (a, b) => Math.hypot((a.x - b.x) * canvas.width, (a.y - b.y) * canvas.height);

// open hand = every fingertip is farther from the wrist than its middle joint
const isOpen = h => [[8, 6], [12, 10], [16, 14], [20, 18]].every(([t, j]) => d(h[0], h[t]) > d(h[0], h[j]))
    && d(h[4], h[17]) > d(h[3], h[17]);

function erase(h) {
    drawingCtx.save();
    drawingCtx.globalCompositeOperation = "destination-out";
    drawingCtx.beginPath();
    drawingCtx.arc(h[9].x * canvas.width, h[9].y * canvas.height, d(h[0], h[9]) * 1.2, 0, 2 * Math.PI);
    drawingCtx.fill();
    drawingCtx.restore();
}

function detectHands() {
    if (video.readyState < 2 || video.videoWidth === 0) {
        requestAnimationFrame(detectHands);
        return;
    }

    const results = handLandmarker.detectForVideo(video, performance.now());

    drawingCtx.font = `${SIZE}px serif`;
    drawingCtx.textAlign = "center";
    drawingCtx.textBaseline = "middle";

    const seen = new Set();
    results.landmarks.forEach((hand, h) => {
        if (isOpen(hand)) { erase(hand); return; }
        for (const tip in TIPS) {
            const key = h + "-" + tip;
            seen.add(key);
            const x = hand[tip].x * canvas.width;
            const y = hand[tip].y * canvas.height;
            const p = prev[key];

            if (p) {
                const dist = Math.hypot(x - p.x, y - p.y);
                const steps = Math.floor(dist / SPACING);
                for (let i = 1; i <= steps; i++) {      // fill gap with evenly spaced emojis
                    stamp(TIPS[tip], p.x + (x - p.x) * i / steps, p.y + (y - p.y) * i / steps);
                }
                if (steps > 0) prev[key] = { x, y };
            } else {
                stamp(TIPS[tip], x, y);
                prev[key] = { x, y };
            }
        }
    });

    for (const key in prev) if (!seen.has(key)) delete prev[key]; // hand left view -> break trail

    requestAnimationFrame(detectHands);
}

startCamera();
createHandLandmarker();

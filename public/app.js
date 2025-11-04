// Import required modules
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Global variables
let currentModel = null;
let isModelLoading = false;
const modelPath = 'stepsbuild-new-compressed.glb'; // File is in the same directory

// Get DOM elements
const loadingElement = document.getElementById('loading');
const progressBar = document.getElementById('progress-bar');
const errorDiv = document.getElementById('error');

// Initialize scene with a clean slate
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87CEEB);

// Setup camera to fill the screen
const camera = new THREE.PerspectiveCamera(
    75, // Even wider field of view
    window.innerWidth / window.innerHeight,
    0.1,  // Near plane
    10000 // Far plane
);

// Position camera extremely close to the building for detailed view
camera.position.set(0, 0.8, 0.5); // Very close, low angle view
camera.lookAt(0, 0.6, 0); // Look at lower portion of the building

// Adjust the camera's up vector to better fill the screen
camera.up.set(0, 1, 0);

// Renderer setup for full screen
const renderer = new THREE.WebGLRenderer({ 
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
    stencil: false,
    depth: true
});

// Set renderer to fill the entire window
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.style.position = 'fixed';
renderer.domElement.style.top = '0';
renderer.domElement.style.left = '0';
renderer.domElement.style.width = '100%';
renderer.domElement.style.height = '100%';
document.body.appendChild(renderer.domElement);

// Set up lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
scene.add(ambientLight);

// Main directional light
const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
directionalLight.position.set(1, 1, 1);
directionalLight.castShadow = true;
scene.add(directionalLight);

// Add a grid helper for better orientation (smaller and less prominent)
const gridHelper = new THREE.GridHelper(10, 10, 0x0000ff, 0x888888);
gridHelper.position.y = -0.5; // Slightly below the model
scene.add(gridHelper);

// Set up orbit controls for very close-up viewing
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.1;
controls.screenSpacePanning = true;
controls.minDistance = 0.1; // Allow getting extremely close
controls.maxDistance = 500;
controls.maxPolarAngle = Math.PI; // Allow looking all around
controls.target.set(0, 0.6, 0); // Look at lower portion of the building

// Model loading with better error handling
// Initialize the GLTF loader
const loader = new GLTFLoader();

// Initialize DRACO loader for compressed models
const initializeLoader = async () => {
    // Skip DRACO if the model doesn't use it
    if (!modelPath.toLowerCase().endsWith('.glb') && !modelPath.toLowerCase().endsWith('.gltf')) {
        console.log('Skipping DRACO loader - not a GLB/GLTF file');
        return false;
    }

    console.log('Initializing DRACO loader...');
    
    try {
        const dracoLoader = new DRACOLoader();
        
        // Try multiple CDNs for the DRACO decoder
        const dracoCDNs = [
            'https://www.gstatic.com/draco/versioned/decoders/1.5.6/',
            'https://cdn.jsdelivr.net/npm/three@0.132.2/examples/js/libs/draco/',
            'https://unpkg.com/three@0.132.2/examples/jsm/libs/draco/gltf/'
        ];
        
        // Try each CDN until one works
        for (const cdn of dracoCDNs) {
            try {
                console.log(`Trying DRACO decoder from: ${cdn}`);
                dracoLoader.setDecoderPath(cdn);
                
                // Use Promise.race to implement a timeout
                await Promise.race([
                    new Promise((resolve, reject) => {
                        dracoLoader.preload();
                        dracoLoader.workerLoadTimeout = 5000; // 5 second timeout per CDN
                        dracoLoader.onload = () => {
                            console.log(`Successfully loaded DRACO decoder from: ${cdn}`);
                            resolve();
                        };
                        dracoLoader.onerror = (err) => {
                            console.warn(`Failed to load DRACO decoder from ${cdn}:`, err);
                            reject(new Error(`Failed to load DRACO decoder from ${cdn}`));
                        };
                    }),
                    new Promise((_, reject) => 
                        setTimeout(() => reject(new Error('DRACO loader timeout')), 5000)
                    )
                ]);
                
                // If we get here, DRACO loaded successfully
                loader.setDRACOLoader(dracoLoader);
                console.log('DRACO loader initialized successfully');
                return true;
                
            } catch (err) {
                console.warn(`Failed to initialize DRACO from ${cdn}`, err);
                continue; // Try next CDN
            }
        }
        
        // If we get here, all CDNs failed
        console.warn('All DRACO decoder sources failed. Proceeding without DRACO compression support.');
        return false;
        
    } catch (error) {
        console.warn('Failed to initialize DRACO loader:', error);
        return false;
    }
};

// Configure texture loading
loader.setResourcePath('');

// Add better error handling for textures
const originalOnTextureError = THREE.TextureLoader.prototype.onError;
THREE.TextureLoader.prototype.onError = function(error) {
    console.warn('Texture loading error:', error);
    return originalOnTextureError ? originalOnTextureError.call(this, error) : null;
};

// Function to center and scale the model in the view
function centerModel(gltf) {
    try {
        // Remove previous model if exists
        if (currentModel) {
            scene.remove(currentModel);
        }

        // Add new model to scene
        currentModel = gltf.scene;
        scene.add(currentModel);
        
        // Calculate bounding box
        const box = new THREE.Box3().setFromObject(currentModel);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        
        // Center the model
        currentModel.position.x = -center.x;
        currentModel.position.y = -center.y;
        currentModel.position.z = -center.z;
        
        // Adjust camera to fit the model
        const maxDim = Math.max(size.x, size.y, size.z);
        const fov = camera.fov * (Math.PI / 180);
        let cameraZ = Math.abs((maxDim / 2) / Math.tan(fov / 2)) * 1.5;
        cameraZ = Math.max(cameraZ, 0.1); // Ensure we don't zoom too close
        camera.position.z = cameraZ;
        
        // Update controls
        controls.target.copy(center);
        controls.update();
        
        // Hide loading message
        const loadingElement = document.getElementById('loading');
        if (loadingElement) {
            loadingElement.style.opacity = '0';
            setTimeout(() => {
                loadingElement.style.display = 'none';
            }, 300);
        }
        
        console.log('Model loaded and centered successfully');
        return true;
    } catch (e) {
        console.error('Error centering model:', e);
        showError(`Error displaying model: ${e.message}`);
        return false;
    }
}

// Function to update loading progress with more detailed information
function updateLoadingProgress(xhr, message = 'Loading model') {
    if (!xhr.lengthComputable) {
        console.log(`${message}: ${xhr.loaded} bytes loaded`);
        return;
    }
    
    const percent = Math.round((xhr.loaded / xhr.total) * 100);
    const loadedMB = (xhr.loaded / (1024 * 1024)).toFixed(2);
    const totalMB = (xhr.total / (1024 * 1024)).toFixed(2);
    const progressText = `${message}: ${percent}% (${loadedMB}MB / ${totalMB}MB)`;
    
    console.log(progressText);
    
    const progressBar = document.getElementById('progress-bar');
    const progressTextElement = document.getElementById('progress-text');
    
    if (progressBar) {
        progressBar.style.width = `${percent}%`;
    }
    
    if (progressTextElement) {
        progressTextElement.textContent = progressText;
    }
}

// Function to load the model
async function loadModel() {
    console.log('Starting model loading process...');
    
    if (isModelLoading) {
        console.log('Model is already loading, skipping...');
        return;
    }
    
    isModelLoading = true;
    showLoading(true);
    hideError();
    
    // Set a timeout to prevent infinite loading
    const loadingTimeout = setTimeout(() => {
        console.warn('Model loading is taking longer than expected...');
    }, 5000);
    
    try {
        console.log('Initializing DRACO loader...');
        const dracoInitialized = await initializeLoader();
        if (!dracoInitialized) {
            console.warn('Proceeding without DRACO compression support');
        } else {
            console.log('DRACO loader ready');
        }
        
        // Remove previous model if exists
        if (currentModel) {
            scene.remove(currentModel);
            currentModel = null;
        }
        
        console.log('Starting model load...');
        const loader = new GLTFLoader();
        
        // First, check if this is a GLB/GLTF file
        const isGLB = modelPath.toLowerCase().endsWith('.glb');
        const isGLTF = modelPath.toLowerCase().endsWith('.gltf');
        
        if (isGLB || isGLTF) {
            console.log(`Loading ${isGLB ? 'GLB' : 'GLTF'} model, initializing DRACO loader...`);
            
            try {
                // Create a new DRACO loader
                const dracoLoader = new DRACOLoader();
                
                // Use a reliable CDN for DRACO decoder
                const dracoPaths = [
                    'https://www.gstatic.com/draco/v1/decoders/',  // Google's CDN
                    'https://cdn.jsdelivr.net/npm/three@0.132.2/examples/js/libs/draco/gltf/',
                    'https://unpkg.com/three@0.132.2/examples/js/libs/draco/gltf/'
                ];
                
                let dracoLoaded = false;
                
                // Try each source until one works
                for (const path of dracoPaths) {
                    try {
                        console.log(`Trying DRACO decoder from: ${path}`);
                        dracoLoader.setDecoderPath(path);
                        dracoLoader.setWorkerLimit(1);
                        
                        // Try to load the DRACO wasm module with a timeout
                        await new Promise((resolve, reject) => {
                            const timeout = setTimeout(() => {
                                reject(new Error('DRACO loader timeout'));
                            }, 5000); // 5 second timeout
                            
                            // Set up error handler first
                            const errorHandler = (error) => {
                                console.warn(`Error loading DRACO from ${path}:`, error);
                                clearTimeout(timeout);
                                reject(error);
                            };
                            
                            // Set up success handler
                            const successHandler = () => {
                                console.log(`Successfully loaded DRACO from ${path}`);
                                clearTimeout(timeout);
                                resolve();
                            };
                            
                            try {
                                console.log(`Attempting to load DRACO from: ${path}`);
                                
                                // Set up event handlers first
                                dracoLoader.onload = successHandler;
                                dracoLoader.onerror = errorHandler;
                                
                                // Then try to preload
                                dracoLoader.preload();
                                
                                // For some versions of three.js, we might need to trigger load manually
                                if (dracoLoader.workerPool) {
                                    // If we get here, the loader is likely ready
                                    clearTimeout(timeout);
                                    resolve();
                                }
                            } catch (e) {
                                clearTimeout(timeout);
                                reject(e);
                            }
                        });
                        
                        // If we get here, DRACO loaded successfully
                        loader.setDRACOLoader(dracoLoader);
                        console.log(`DRACO loader initialized successfully from ${path}`);
                        dracoLoaded = true;
                        break;
                        
                    } catch (err) {
                        console.warn(`Failed to load DRACO from ${path}:`, err);
                        continue;
                    }
                }
                
                if (!dracoLoaded) {
                    // If DRACO loading fails, try to load without DRACO
                    console.warn('Could not load DRACO decoder, attempting to load without DRACO support');
                    // Remove any existing DRACO loader
                    loader.dracoLoader = null;
                    
                    // Show a warning to the user
                    showError('Warning: Loading without DRACO compression. The model might not display correctly.', 'warning');
                }
                
            } catch (error) {
                console.error('Error initializing DRACO loader, falling back to standard loading:', error);
                // Continue without DRACO support
                loader.dracoLoader = null;
            }
        } else {
            console.log('Skipping DRACO - model is not a GLB/GLTF file');
        }
        
        console.log('Starting to load model from:', modelPath);
        
        // Create a promise to handle the loading
        console.log('Creating load promise for:', modelPath);
        
        // Show initial loading state
        updateLoadingProgress({ loaded: 0, total: 1, lengthComputable: false }, 'Starting model load');
        
        // Create a promise to handle the model loading
        return new Promise((resolve, reject) => {
            console.log('Starting model load from:', modelPath);
            
            // Add a timeout for the model loading
            const modelLoadTimeout = setTimeout(() => {
                const error = new Error('Model loading timed out after 30 seconds');
                console.error('Model load timeout:', error);
                showError('Model took too long to load. Please try again or check your connection.');
                reject(error);
            }, 30000);
            
            console.log('Initiating THREE.GLTFLoader.load()');
            
            // Set up progress tracking
            const onProgress = (xhr) => {
                updateLoadingProgress(xhr, 'Loading model');
            };
            
            // Set up error handling
            const onError = (error) => {
                console.error('Load error details:', {
                    message: error.message,
                    name: error.name,
                    stack: error.stack,
                    type: error.type,
                    url: error.url
                });
                
                // Provide more user-friendly error messages
                let errorMessage = 'Failed to load model';
                if (error.message.includes('DRACOLoader')) {
                    errorMessage = 'This model requires DRACO compression support which could not be loaded. Please try a different browser or model.';
                } else if (error.message.includes('404')) {
                    errorMessage = 'Model file not found. Please check the file path.';
                }
                
                showError(errorMessage);
                clearTimeout(modelLoadTimeout);
                reject(new Error(errorMessage));
            };
            
            // Start loading the model
            loader.load(
                modelPath,
                (gltf) => {
                    console.log('Model loaded successfully!', gltf);
                    try {
                        // Add model to scene
                        currentModel = gltf.scene;
                        scene.add(currentModel);
                        
                        // Simple model centering and camera setup
                        const box = new THREE.Box3().setFromObject(currentModel);
                        const center = box.getCenter(new THREE.Vector3());
                        const size = box.getSize(new THREE.Vector3());
                        
                        console.log('Model dimensions:', size);
                        console.log('Model center:', center);
                        
                        // Position camera extremely close to building
                        const maxDim = Math.max(size.x, size.y, size.z);
                        const distance = maxDim * 0.15; // Extremely close - 0.15x multiplier
                        
                        // Position camera very close with low angle
                        camera.position.copy(center);
                        camera.position.z += distance;
                        camera.position.y += distance * 0.2; // Very low angle for ground-level view
                        
                        // Make sure camera looks at the center
                        camera.lookAt(center);
                        camera.updateProjectionMatrix();
                        
                        // Update controls if they exist
                        if (controls) {
                            controls.target.copy(center);
                            controls.update();
                        }
                        
                        // Add a point light at camera position for better visibility
                        const cameraLight = new THREE.PointLight(0xffffff, 1, 100);
                        cameraLight.position.copy(camera.position);
                        scene.add(cameraLight);
                        
                        // Make sure model is visible (check material settings)
                        currentModel.traverse((node) => {
                            if (node.isMesh) {
                                // Ensure material is visible
                                if (node.material) {
                                    node.material.side = THREE.DoubleSide; // Show both sides
                                    node.material.needsUpdate = true;
                                }
                            }
                        });
                        
                        console.log('Adjusted camera position:', camera.position);
                        
                        // Clear existing lights
                        scene.children = scene.children.filter(child => !(child instanceof THREE.Light));
                        
                        // Add bright ambient light
                        const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
                        scene.add(ambientLight);
                        
                        // Add strong directional light from top-right
                        const dirLight = new THREE.DirectionalLight(0xffffff, 2);
                        dirLight.position.set(10, 20, 10);
                        dirLight.castShadow = true;
                        dirLight.shadow.mapSize.width = 2048;
                        dirLight.shadow.mapSize.height = 2048;
                        dirLight.shadow.camera.near = 0.5;
                        dirLight.shadow.camera.far = 500;
                        scene.add(dirLight);
                        scene.add(dirLight.target);
                        
                        // Add fill light from the opposite side
                        const fillLight = new THREE.DirectionalLight(0xffffff, 0.5);
                        fillLight.position.set(-10, 10, -10);
                        scene.add(fillLight);
                        
                        // Add rim light
                        const rimLight = new THREE.DirectionalLight(0xffffff, 1);
                        rimLight.position.set(0, 10, -10);
                        scene.add(rimLight);
                        
                        // Add a ground plane to catch shadows
                        const groundGeometry = new THREE.PlaneGeometry(1000, 1000);
                        const groundMaterial = new THREE.MeshStandardMaterial({
                            color: 0xdddddd,
                            side: THREE.DoubleSide
                        });
                        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
                        ground.rotation.x = -Math.PI / 2;
                        ground.position.y = box.min.y; // Align with the bottom of the model
                        ground.receiveShadow = true;
                        scene.add(ground);
                        
                        // Add a grid helper for better spatial reference
                        const gridHelper = new THREE.GridHelper(1000, 20, 0x000000, 0x888888);
                        gridHelper.position.y = box.min.y + 0.1; // Slightly above the ground
                        scene.add(gridHelper);
                        
                        // Enable shadows if needed
                        currentModel.traverse((node) => {
                            if (node.isMesh) {
                                node.castShadow = true;
                                node.receiveShadow = true;
                            }
                        });
                        
                        // Force render with multiple passes
                        renderer.setClearColor(0x87CEEB, 1);
                        renderer.gammaOutput = true;
                        renderer.gammaFactor = 2.2;
                        
                        // Force a few renders to ensure everything is displayed
                        for (let i = 0; i < 3; i++) {
                            renderer.render(scene, camera);
                        }
                        
                        console.log('Model successfully loaded and processed');
                        
                        clearTimeout(modelLoadTimeout);
                        resolve(gltf);
                    } catch (error) {
                        console.error('Error processing model:', error);
                        reject(new Error(`Failed to process model: ${error.message}`));
                    }
                },
                (xhr) => {
                    updateLoadingProgress(xhr, 'Loading model');
                },
                (error) => {
                    console.error('Load error details:', {
                        message: error.message,
                        name: error.name,
                        stack: error.stack,
                        type: error.type,
                        url: error.url
                    });
                    clearTimeout(modelLoadTimeout);
                    reject(new Error(`Failed to load model: ${error.message || 'Unknown error'}`));
                }
            );
        });
        
        console.log('Model loaded and displayed successfully');
    } catch (error) {
        console.error('Error in loadModel:', error);
        showError(`Error: ${error.message}`);
        throw error; // Re-throw to be caught by the caller
    } finally {
        clearTimeout(loadingTimeout);
        isModelLoading = false;
        showLoading(false);
        console.log('Loading state reset');
    }
}

// Load model without DRACO compression
function loadWithoutDRACO() {
    return new Promise((resolve, reject) => {
        console.log('Loading without DRACO from:', modelPath);
        const tempLoader = new GLTFLoader();
        
        // Create a file URL that's guaranteed to be absolute
        const modelUrl = new URL(modelPath, window.location.href).href;
        console.log('Loading model from URL:', modelUrl);
        
        tempLoader.load(
            modelUrl,
            (gltf) => {
                try {
                    if (centerModel(gltf)) {
                        resolve(gltf);
                    } else {
                        reject(new Error('Failed to center model'));
                    }
                } catch (error) {
                    console.error('Error processing model:', error);
                    reject(new Error(`Failed to process model: ${error.message}`));
                }
            },
            (xhr) => {
                if (xhr.lengthComputable) {
                    const percent = (xhr.loaded / xhr.total) * 100;
                    console.log(`${percent.toFixed(2)}% loaded`);
                    const progressText = document.getElementById('progress-text');
                    if (progressText) {
                        progressText.textContent = `Loading: ${percent.toFixed(2)}%`;
                    }
                }
            },
            (error) => {
                console.error('Error loading model without DRACO:', error);
                reject(new Error(`Failed to load model: ${error.message || 'Unknown error'}`));
            }
        );
    });
}

// Update loading progress
function updateProgress(xhr) {
    if (xhr.lengthComputable) {
        const percent = (xhr.loaded / xhr.total) * 100;
        const progressBar = document.getElementById('progress-bar');
        if (progressBar) {
            progressBar.style.width = `${percent}%`;
        }
        console.log(`${percent.toFixed(2)}% loaded`);
    }
}

// Reload the model
function reloadModel() {
    loadModel().catch(console.error);
}

// Helper function to format bytes
function formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

// Helper function to show messages (error or warning)
function showError(message, type = 'error') {
    const errorElement = document.getElementById('error-message');
    if (errorElement) {
        errorElement.textContent = message;
        errorElement.className = type; // Add class for styling
        errorElement.style.display = 'block';
        
        // Auto-hide warnings after 5 seconds
        if (type === 'warning') {
            setTimeout(() => {
                if (errorElement.textContent === message) {
                    errorElement.style.display = 'none';
                }
            }, 5000);
        }
        
        // Hide loading indicator when showing error
        if (type === 'error') {
            showLoading(false);
        }
    }
    console[type === 'error' ? 'error' : 'warn'](message);
}

// Show loading state
function showLoading(show) {
    if (loadingElement) {
        loadingElement.style.display = show ? 'flex' : 'none';
    }
    if (progressBar) {
        progressBar.style.width = show ? '0%' : '100%';
    }
}

// Hide error message
function hideError() {
    if (errorDiv) {
        errorDiv.style.display = 'none';
    }
}

// Start loading the model when the script loads
document.addEventListener('DOMContentLoaded', () => {
    // Add retry button functionality
    const retryButton = document.getElementById('retry-button');
    if (retryButton) {
        retryButton.addEventListener('click', () => {
            if (errorDiv) {
                errorDiv.style.display = 'none';
            }
            loadModel();
        });
    }
});

// Handle window resize
function onWindowResize() {
    // Update camera aspect ratio
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    
    // Update renderer size and pixel ratio
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    
    // Adjust camera position based on new aspect ratio
    if (currentModel) {
        const box = new THREE.Box3().setFromObject(currentModel);
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const fov = camera.fov * (Math.PI / 180);
        let distance = Math.abs(maxDim / Math.sin(fov / 2)) * 0.8;
        camera.position.z = distance;
        camera.lookAt(0, 0, 0);
    }
    
    // Force a render update
    renderer.render(scene, camera);
}

window.addEventListener('resize', onWindowResize);

// Animation loop with error handling and forced updates
let lastRenderTime = 0;
const frameRate = 30; // Target frame rate
const frameInterval = 1000 / frameRate;

function animate(timestamp) {
    try {
        requestAnimationFrame(animate);
        
        // Throttle the frame rate
        const deltaTime = timestamp - lastRenderTime;
        if (deltaTime < frameInterval) return;
        
        lastRenderTime = timestamp - (deltaTime % frameInterval);
        
        // Update controls and render
        controls.update();
        renderer.render(scene, camera);
    } catch (error) {
        console.error('Error in animation loop:', error);
    }
}

// Start the animation loop when the page loads
window.addEventListener('load', () => {
    try {
        animate();
        // Start loading the model after the page is fully loaded
        loadModel().catch(error => {
            console.error('Error loading model:', error);
            showError('Failed to load model: ' + error.message);
        });
    } catch (e) {
        console.error('Error starting animation:', e);
        showError('Failed to start animation: ' + e.message);
    }
});
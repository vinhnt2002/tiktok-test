import base64
import json
import re
import requests
from PIL import Image
import io
from wasmtime import Store, Module, Instance, Linker, Func, FuncType, ValType

# --- Legacy helper functions (kept as-is functionally) ---
def get_wasm_binary() -> bytes:
    """Return the WASM binary embedded directly in the code."""
    from wasm_data import WASM_BASE64
    wasm_b64 = WASM_BASE64
    return base64.b64decode(wasm_b64)

def setup_wasm_instance(wasm_bytes: bytes) -> (Store, Instance):
    store = Store()
    module = Module(store.engine, wasm_bytes)
    linker = Linker(store.engine)
    def env_c(a, b, c): pass
    def env_b(): 
        import time
        return float(time.time() * 1000)
    def env_a(a): return 0
    linker.define_func("a", "c", FuncType([ValType.i32(), ValType.i32(), ValType.i32()], []), env_c)
    linker.define_func("a", "b", FuncType([], [ValType.f64()]), env_b)
    linker.define_func("a", "a", FuncType([ValType.i32()], [ValType.i32()]), env_a)
    instance = linker.instantiate(store, module)
    return store, instance

def decrypt_data(store: Store, instance: Instance, encrypted_data: bytes) -> dict:
    memory = instance.exports(store)["d"]
    malloc = instance.exports(store)["f"]
    free = instance.exports(store)["m"]
    decrypt_func = instance.exports(store)["h"]
    in_len = len(encrypted_data)
    in_ptr = malloc(store, in_len)
    memory.write(store, encrypted_data, in_ptr)
    out_len_ptr = malloc(store, 4)
    decrypt_func(store, in_ptr, in_len, 0, out_len_ptr)
    out_len_bytes = memory.read(store, out_len_ptr, out_len_ptr + 4)
    out_len = int.from_bytes(out_len_bytes, 'little')
    if out_len <= 0:
        free(store, in_ptr)
        free(store, out_len_ptr)
        raise ValueError("WASM decrypt function returned invalid output length.")
    out_ptr = malloc(store, out_len)
    decrypt_func(store, in_ptr, in_len, out_ptr, out_len_ptr)
    decrypted_bytes = memory.read(store, out_ptr, out_ptr + out_len)
    free(store, in_ptr)
    free(store, out_ptr)
    free(store, out_len_ptr)
    decrypted_json_str = decrypted_bytes.decode('utf-8')
    # Add handling to trim any trailing garbage characters at the end of the JSON string if present
    try:
        last_brace = decrypted_json_str.rfind('}')
        if last_brace != -1:
            json_part = decrypted_json_str[:last_brace + 1]
            return json.loads(json_part)
        else:
             return json.loads(decrypted_json_str)
    except json.JSONDecodeError:
        print("Failed to decode JSON, returning raw string.")
        return decrypted_json_str


# --- New helper functions ---
def download_image_as_bytes(url: str) -> bytes:
    """Download an image from a URL and return its content as bytes."""
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status() # Raise if status code is not 2xx
        return response.content
    except requests.RequestException as e:
        print(f"Error downloading image from {url}: {e}")
        return None

def encode_image_to_base64(image_bytes: bytes) -> str:
    """Encode image bytes into a Base64 string."""
    return base64.b64encode(image_bytes).decode('utf-8')

def get_image_dimensions(image_bytes: bytes) -> tuple:
    """Get image dimensions (width, height) from bytes."""
    try:
        image = Image.open(io.BytesIO(image_bytes))
        return image.size  # (width, height)
    except Exception as e:
        print(f"Error getting image dimensions: {e}")
        return None, None

def calculate_drag_width(background_bytes: bytes, puzzle_bytes: bytes, tip_x: int = 0) -> int:
    """Calculate drag_width based on image sizes.
    Typically drag_width = background width - puzzle piece width"""
    bg_width, bg_height = get_image_dimensions(background_bytes)
    puzzle_width, puzzle_height = get_image_dimensions(puzzle_bytes)
    
    if bg_width and puzzle_width:
        # Typically: drag_width = background width - puzzle width
        drag_width = bg_width - puzzle_width
        print(f"      Background size: {bg_width}x{bg_height}")
        print(f"      Puzzle size: {puzzle_width}x{puzzle_height}")
        print(f"      Calculated drag_width: {drag_width}")
        return drag_width
    else:
        # Fallback if dimensions cannot be obtained
        print("      Could not get image dimensions, using default drag_width: 348")
        return 348

# --- Main Execution ---
if __name__ == "__main__":
    # Data from your API captcha get response

    try:
        # Steps 1 & 2: Decode payload and extract URLs
        print("[1/4] Decoding API data and extracting URLs...")
        encrypted_payload = base64.b64decode(api_response_data)
        wasm_binary = get_wasm_binary()
        wasm_store, wasm_instance = setup_wasm_instance(wasm_binary)
        decrypted_result = decrypt_data(wasm_store, wasm_instance, encrypted_payload)
        
        question_data = decrypted_result.get('question', {})
        background_url = question_data.get('url1')
        puzzle_url = question_data.get('url2')

        if not (background_url and puzzle_url):
            raise ValueError("Could not find image URLs in the decrypted data.")

        print(f"      Background URL: {background_url}")
        print(f"      Puzzle URL: {puzzle_url}")
        
        # Step 3: Download image content
        print("\n[2/4] Downloading image content...")
        background_bytes = download_image_as_bytes(background_url)
        puzzle_bytes = download_image_as_bytes(puzzle_url)

        if not (background_bytes and puzzle_bytes):
            raise ConnectionError("Failed to download one or both captcha images.")
        
        print("      Download successful.")
        
        # Step 4: Encode images to Base64 and calculate drag_width
        print("\n[3/4] Encoding images to Base64 and calculating drag_width...")
        background_base64 = encode_image_to_base64(background_bytes)
        puzzle_base64 = encode_image_to_base64(puzzle_bytes)
        print("      Encoding successful.")
        
        # Calculate drag_width from JSON data and image sizes
        tip_x = question_data.get('tip_x', 0)
        tip_y = question_data.get('tip_y', 0)
        print(f"      Captcha tip position: x={tip_x}, y={tip_y}")
        
        drag_width = calculate_drag_width(background_bytes, puzzle_bytes, tip_x)

        # Create the final payload to send to the solver API
        payload_for_solver = {
            "puzzle_image_base64": puzzle_base64,
            "background_image_base64": background_base64,
            "drag_width": drag_width,
            "tip_x": tip_x,
            "tip_y": tip_y
        }

        print("\n[4/4] Final payload for the solver API:")
        print(json.dumps(payload_for_solver, indent=2))
        
        # --- You would send this payload ---
        # Example:
        # solver_api_url = "https://your-solver-api-endpoint.com/slide"
        # headers = {"Content-Type": "application/json"}
        # response = requests.post(solver_api_url, json=payload_for_solver, headers=headers)
        # print("\nSolver API Response:", response.json())


    except Exception as e:
        print(f"\nAn error occurred: {e}")
import base64
import json
import re
import requests
from PIL import Image
import io
from wasmtime import Store, Module, Instance, Linker, Func, FuncType, ValType

# --- Helper Functions ---
def extract_wasm_from_js(js_code: str) -> bytes:
    """Extract the base64 string of the WASM module from the JavaScript file."""
    match = re.search(r'"data:application/octet-stream;base64,([^"]+)"', js_code)
    if not match:
        raise ValueError("Could not find WASM binary in the JavaScript file.")
    
    wasm_b64 = match.group(1)
    wasm_bytes = base64.b64decode(wasm_b64)
    return wasm_bytes

def setup_wasm_instance(wasm_bytes: bytes) -> (Store, Instance):
    """Initialize and configure a WebAssembly instance with the required imports."""
    store = Store()
    module = Module(store.engine, wasm_bytes)
    linker = Linker(store.engine)

    def env_c(a, b, c):
        pass
    def env_b():
        import time
        return float(time.time() * 1000)
    def env_a(a):
        return 0

    linker.define_func("a", "c", FuncType([ValType.i32(), ValType.i32(), ValType.i32()], []), env_c)
    linker.define_func("a", "b", FuncType([], [ValType.f64()]), env_b)
    linker.define_func("a", "a", FuncType([ValType.i32()], [ValType.i32()]), env_a)
    
    instance = linker.instantiate(store, module)
    return store, instance

def decrypt_data(store: Store, instance: Instance, encrypted_data: bytes) -> dict:
    """Use the WASM instance to decrypt data."""
    memory = instance.exports(store)["d"]
    malloc = instance.exports(store)["f"]
    free = instance.exports(store)["m"]
    decrypt_func = instance.exports(store)["h"]

    in_len = len(encrypted_data)
    in_ptr = malloc(store, in_len)
    if in_ptr == 0:
        raise MemoryError("WASM malloc failed for input buffer")
    
    memory.write(store, encrypted_data, in_ptr)
    
    out_len_ptr = malloc(store, 4)
    if out_len_ptr == 0:
        free(store, in_ptr)
        raise MemoryError("WASM malloc failed for out_len_ptr")

    decrypt_func(store, in_ptr, in_len, 0, out_len_ptr)
    
    out_len_bytes = memory.read(store, out_len_ptr, out_len_ptr + 4)
    out_len = int.from_bytes(out_len_bytes, 'little')
    
    if out_len <= 0:
        free(store, in_ptr)
        free(store, out_len_ptr)
        raise ValueError("WASM decrypt function returned invalid output length.")
        
    out_ptr = malloc(store, out_len)
    if out_ptr == 0:
        free(store, in_ptr)
        free(store, out_len_ptr)
        raise MemoryError("WASM malloc failed for output buffer")

    decrypt_func(store, in_ptr, in_len, out_ptr, out_len_ptr)
    
    decrypted_bytes = memory.read(store, out_ptr, out_ptr + out_len)

    free(store, in_ptr)
    free(store, out_ptr)
    free(store, out_len_ptr)
    
    decrypted_json_str = decrypted_bytes.decode('utf-8')
    
    try:
        last_brace = decrypted_json_str.rfind('}')
        if last_brace != -1:
            json_part = decrypted_json_str[:last_brace + 1]
            return json.loads(json_part)
        else:
            return json.loads(decrypted_json_str)
    except json.JSONDecodeError as e:
        print(f"JSON decode error: {e}")
        print(f"Full string: {decrypted_json_str}")
        raise

def download_image(url: str) -> bytes:
    """Download an image from a URL and return its bytes content."""
    try:
        response = requests.get(url, timeout=30)
        response.raise_for_status()
        return response.content
    except requests.RequestException as e:
        print(f"Error downloading image from {url}: {e}")
        return None

def encode_image_to_base64(image_bytes: bytes) -> str:
    """Encode image bytes to a Base64 string."""
    return base64.b64encode(image_bytes).decode('utf-8')

def get_image_dimensions(image_bytes: bytes) -> tuple:
    """Get image dimensions (width, height) from bytes."""
    try:
        image = Image.open(io.BytesIO(image_bytes))
        return image.size
    except Exception as e:
        print(f"Error getting image dimensions: {e}")
        return None, None

def calculate_drag_width(background_bytes: bytes, puzzle_bytes: bytes, tip_x: int = 0) -> int:
    """Calculate drag_width based on image dimensions."""
    bg_width, bg_height = get_image_dimensions(background_bytes)
    puzzle_width, puzzle_height = get_image_dimensions(puzzle_bytes)
    
    if bg_width and puzzle_width:
        drag_width = bg_width - puzzle_width
        print(f"      Background size: {bg_width}x{bg_height}")
        print(f"      Puzzle size: {puzzle_width}x{puzzle_height}")
        print(f"      Calculated drag_width: {drag_width}")
        return drag_width
    else:
        print("      Could not get image dimensions, using default drag_width: 348")
        return 348

def create_captcha_body(puzzle_base64: str, background_base64: str, drag_width: int, tip_x: int = 0, tip_y: int = 0) -> str:
    """
    Create the captchaBody for the verify request.
    Based on analysis, captchaBody appears to be a base64 string containing the slide position information.
    """
    # Build the payload containing captcha information
    captcha_data = {
        "puzzle_image": puzzle_base64,
        "background_image": background_base64,
        "drag_width": drag_width,
        "tip_x": tip_x,
        "tip_y": tip_y,
        "timestamp": int(time.time() * 1000)
    }
    
    # Convert to JSON and base64-encode
    json_str = json.dumps(captcha_data)
    captcha_body = base64.b64encode(json_str.encode('utf-8')).decode('utf-8')
    
    return captcha_body

# --- Main Execution ---
if __name__ == "__main__":
    import time
    
    # Read captcha.js file
    with open("use strict;.txt", "r", encoding="utf-8") as f:
        js_code = f.read()

    # Data from your API response
    api_response_data = "rAAUABvopW6f7qutFO8P+cNIZoY6mIqsQ9g3mmelVsjL5N7I+GYkscgrTttgixBZQro49XlPPfthpyxlojSrrsO/DTSZkfy2KHJUbuD+iMdBbjk4i3SGhibRc480CGfkJD0iUtSEKHSg0yPlySGJK7xlI01owkOTOs+iqaTJ4kFqGPSpTo3YYSN/NuIE1chE2oGcf09EoYxbqwkJkEHgVhC1UOjg3+YDK6uf45ptzy7JjYdFHrkobwa6TsqOh9qruP+E0Qr3K49blJ4G+V3CbHc04kPeaJv4eZn23NvP4JcJ8MfrtiIJh/zO1RQVAe2/VGpzROHl0cTxZvOTPbCB/n7fuyADE7CqqCUO9ffcrQWDoupVNhWZDiKGlFeDxq3N95v7O6Qw2wtFpkugkFp7n3swnOOfWhp26yxSD2fwddfhiyU9UQdjw10brMsWvNIclIIS137YUPBSzzB2Plemuy4yKH7/9IstrT5fcTAkSH1AUS93ByiQKVY30/mq7YvAbgeUfOPXXjihg7ruFQ7uhnGQG8SAQTqEh0qbJON9IYUvT3b5vMxh2TaK2JSpuRvEHwKch6EXCJ3uTCaMt74eGeWUoT3PpM8xDx+ZuNgosOhLuSjGcIlj0PoXhw2SVcanG/TftQP12DPJodoHr4+42N3koEXjAKpNPEi8MwhNu6flCrZIFcQVPJPKoWErt0Y7u9ZYOhMt+0wtFnHRUlc/Ghwb+dF56mPeRVr2Jc+n3uItpzCZpfN6q//hkytTDJ6wgjHoe2HjCWcQrPptJmeZsIgYNADgPN+cOJaTX/UGR1n9NnUU+h6/y5cD1H3cXNhm+KoWK3atUGH788uwtd1whVUj2Bd6U8Fdvco4Qn06Ucxgki1cj+XRTyy6epjdTGNmr7GRa/O35RAmP2Cv2+E5WdgM8kJKPGZWpd/y/PoaxiwGktb6FYC9XzPvy9EmrBWGAe92BOnei9vILXy/5CEvHS2WWOhYnAbvnERAj6z03Hkvv/e+XosZREKFPId1M72kgui2l1WwJILdbbS9VPqk0U/F6Or9kWqIi5lLXoQQtNj4GKny8ZVYGSqgFyw3URa9c/q41okyTNYGn9OvB3hc3/6ksoQ="

    try:
        # Step 1: Decode API data
        print("[1/5] Decoding API data from Base64...")
        encrypted_payload = base64.b64decode(api_response_data)
        print(f"      Encrypted payload length: {len(encrypted_payload)} bytes")

        # Step 2: Extract and decode WASM binary
        print("\n[2/5] Extracting and decoding WASM binary...")
        wasm_binary = extract_wasm_from_js(js_code)
        print(f"      WASM binary length: {len(wasm_binary)} bytes")

        # Step 3: Initialize WebAssembly instance
        print("\n[3/5] Initializing WebAssembly instance...")
        wasm_store, wasm_instance = setup_wasm_instance(wasm_binary)
        print("      WASM instance created successfully.")

        # Step 4: Decrypt payload using the WASM module
        print("\n[4/5] Decrypting payload using WASM module...")
        decrypted_result = decrypt_data(wasm_store, wasm_instance, encrypted_payload)
        print("      Decryption successful.")
        
        # Print decrypted JSON result
        print("\n--- DECRYPTED JSON DATA ---")
        print(json.dumps(decrypted_result, indent=2))
        
        # Step 5: Download images and create captchaBody
        print("\n[5/5] Creating captchaBody for verify request...")
        question_data = decrypted_result.get('question', {})
        question_url1 = question_data.get('url1')
        question_url2 = question_data.get('url2')
        
        if not question_url1 or not question_url2:
            raise ValueError("Could not find image URLs in decrypted data.")
        
        print(f"      Background URL: {question_url1}")
        print(f"      Puzzle URL: {question_url2}")
        
        # Download images
        background_bytes = download_image(question_url1)
        puzzle_bytes = download_image(question_url2)
        
        if not (background_bytes and puzzle_bytes):
            raise ConnectionError("Failed to download one or both captcha images.")
        
        # Encode images to Base64
        background_base64 = encode_image_to_base64(background_bytes)
        puzzle_base64 = encode_image_to_base64(puzzle_bytes)
        
        # Calculate drag_width
        tip_x = question_data.get('tip_x', 0)
        tip_y = question_data.get('tip_y', 0)
        drag_width = calculate_drag_width(background_bytes, puzzle_bytes, tip_x)
        
        # Create captchaBody
        captcha_body = create_captcha_body(puzzle_base64, background_base64, drag_width, tip_x, tip_y)
        
        print(f"\n--- CAPTCHA BODY FOR VERIFY REQUEST ---")
        print(f"captchaBody: {captcha_body}")
        
        # Generate a complete curl command
        print(f"\n--- COMPLETE CURL COMMAND ---")
        curl_command = f'''curl "https://api-verification-useast5.tiktokshops.us/captcha/verifyV2?lang=en&app_name=&h5_sdk_version=3.0.51&h5_sdk_use_type=cdn&sdk_version=1.0.19&iid=0&did=0&device_id=0&ch=web_text&aid=4068&os_type=2&mode=slide&tmp={int(time.time() * 1000)}&platform=pc&webdriver=false&shark_log_id=202509150350139974338AFA29AF71ADCD&refer_path=%2Fpromotion%2Fmarketing-tools%2Fregular-flash-sale%2Fcreate&fp=verify_mfhn87qm_Blz8LhrM_fd4X_4TYt_9YFT_0fYl4KrW6XlU&type=verify&detail=RO2bttriOtRj-MFjj9q0SGfS-TSXO15a4PhEpGcdh2Gcpqb-yGZvazJQSdu7j0kwDCL2CBtXVD*SIKdLecLvdlwvlXP-fcKIeZHyi75cMhoyjEPeofQjIzfBmHjPuaN2vTV5wzFdEZdZYernhHPJ7yhpC4Q7uTEm3fQzdXbp-vZxiLzv8XR-7vve1eadRHlZpsMEcmBuDwIn4HQTsgOpTbvRAQw8IA4oLaEv5HQ3q--0sz6fKXwqla*kkNwetEiszxFzp8uLuJvJBoSx3J0zk2-1qu3UivJU6fC*Z4elwpWCUE7sUweg4dG9Odm-JiJ4RK6zmGGhSYfZBaD-dqO3EKihk6AT8qwk5A6Ullasl0z2ffyNPWdqgA9vCdmllxGZ70BHOLCa5ZSfHBPiwnDrPUm1jptM9ddDNSvEPe*WXk4j8Hp*Tv9fZOZT8NrhdKWg8I2cieViFlzrLuflRMFJ0aRZN*Tj1h0REB11NSixc3Jy*qtmWxSvXbjGv59JofSg0-HfF*eFL*8ouUMmBZLnigSnKPi8ClqFor1ziq5L3wqx0E2ztdUuj1gt*VzOb3Pn9naJJ536RhRt5gvBcPF8Ejh8i*Lp2sn4TCF2lRMYMHFt8xVn0WqafzA4FRFEOTWicNuTYWu8*Mzvy5sleqdzn18LUN3qvUyYD9XWC72D4R-iLuUPnKvm-xeTfYK3zoFyNdp9pOc-*rHoAp-ZeQ72YffPxQ2bIia0CXqx8jwbVTxSa728LKucOtyYMJINZSY3FvIGSKL6w6TbunwiRPFDfWA*0A5nqePiyyf-pAA7yKiqNkF*-acjM6yur632iwkJQH1gaMbGtKAz*EdFxrrYk0JPI2rGpNpZLNiAxHX0w2Xcz5A9AkiRWUMN5klAdV9UhmjkgC5bHtnbB90UeY9YvczpzUv4erAI5Oozf2WCZgRtkgEksYKwYVtgGgnHKYiCJ9LYmU--laRbH00QrSdw*NVSjWLN2xh3N7w.&server_sdk_env=%7B%22idc%22:%22useast5%22,%22region%22:%22US-TTP%22,%22server_type%22:%22business%22%7D&subtype=slide&challenge_code=99999&os_name=windows&h5_check_version=1.0.19&xx-tt-dd=qJI7ttpVdGKKbSBvYqmaf0aPo&msToken=NSMO1moQbs-LUnakSRKuc8KDrC32d9urhLFtcFJSJf-lYVS-HGTy9vfetMccqFhbmJmXYw6GQWtz1feQ-0fxWKgS7vyIJ0Sb00R7Y-g9mnBuslwM3lMXlX9aG4aabrTH95pIJg==&X-Bogus=DFSzswVLsz3lE2udCH0sXu6-55xO&X-Gnarly=Mx8R3gQmaPDrqWMJap9V0KXUvvLZvuHp3Dm0oWNVkEEXEJKWPnOP1jgoiwGp4mcW68wi8Lith/aYhEaDaAINV095388h9sVgBH6Jk5xX-Eebb9cXiGU--ok4kYls/tDZoJBKUWO8it-m5n1zE8GIqt5BOTaUeO66MFvdxtfcqp7BUuyiD9c/zbZoFC15WvYwCdOScN6tLE6HgUhDmkma4fnUC1dYiaic7gjOAxii6iJkZzuLJHv4skWmx-tapykZgTc-JUwLZbaI" \\
  -H "accept: application/json, text/plain, */*" \\
  -H "accept-language: en-US,en;q=0.9" \\
  -H "content-type: application/json" \\
  -H "origin: https://seller-us.tiktok.com" \\
  -H "priority: u=1, i" \\
  -H "referer: https://seller-us.tiktok.com/" \\
  -H "sec-ch-ua: \\"Chromium\\";v=\\"140\\", \\"Not=A?Brand\\";v=\\"24\\", \\"Google Chrome\\";v=\\"140\\"" \\
  -H "sec-ch-ua-mobile: ?0" \\
  -H "sec-ch-ua-platform: \\"Windows\\"" \\
  -H "sec-fetch-dest: empty" \\
  -H "sec-fetch-mode: cors" \\
  -H "sec-fetch-site: cross-site" \\
  -H "user-agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" \\
  --data-raw "{{\\"captchaBody\\":\\"{captcha_body}\\"}}"'''
        
        print(curl_command)

    except Exception as e:
        print(f"\nAn error occurred: {e}")

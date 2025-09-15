import base64
import json
import re
from wasmtime import Store, Module, Instance, Linker, Func, FuncType, ValType

# --- Helper Functions ---
def extract_wasm_from_js(js_code: str) -> bytes:
    """
    Extract the base64 string of the WASM module from the JavaScript file.
    """
    # Find the base64 string embedded in the file which represents the WASM binary
    # Based on code pattern: x || (x = "data:application/octet-stream;base64,...")
    match = re.search(r'"data:application/octet-stream;base64,([^"]+)"', js_code)
    if not match:
        raise ValueError("Could not find WASM binary in the JavaScript file.")
    
    wasm_b64 = match.group(1)
    wasm_bytes = base64.b64decode(wasm_b64)
    return wasm_bytes

def setup_wasm_instance(wasm_bytes: bytes) -> (Store, Instance):
    """
    Initialize and configure a WebAssembly instance with the required imported functions.
    """
    store = Store()
    module = Module(store.engine, wasm_bytes)
    linker = Linker(store.engine)

    # This WASM module requires 3 imported functions from the JavaScript environment.
    # Provide dummy implementations for them.
    # From JS analysis: A = { a: rA }; K(0, x, A, function(A) { ... })
    # and rA = { c: function..., b: function..., a: function...}
    def env_c(a, b, c): # Corresponds to Array.prototype.copyWithin
        pass
    def env_b(): # Corresponds to Date.now
        import time
        return float(time.time() * 1000)
    def env_a(a): # Corresponds to memory growth, wasmtime handles this; placeholder is enough
        return 0

    linker.define_func("a", "c", FuncType([ValType.i32(), ValType.i32(), ValType.i32()], []), env_c)
    linker.define_func("a", "b", FuncType([], [ValType.f64()]), env_b)
    linker.define_func("a", "a", FuncType([ValType.i32()], [ValType.i32()]), env_a)
    
    instance = linker.instantiate(store, module)
    return store, instance

def decrypt_data(store: Store, instance: Instance, encrypted_data: bytes) -> dict:
    """
    Use the WASM instance to decrypt data.
    """
    # Lấy các hàm và memory từ instance WASM
    memory = instance.exports(store)["d"]
    malloc = instance.exports(store)["f"]
    free = instance.exports(store)["m"]
    decrypt_func = instance.exports(store)["h"] # _cmd_clientDecrypt

    # 1. Allocate memory inside WASM for the input data
    in_len = len(encrypted_data)
    in_ptr = malloc(store, in_len)
    if in_ptr == 0:
        raise MemoryError("WASM malloc failed for input buffer")
    
    # 2. Write the encrypted data into WASM memory
    memory.write(store, encrypted_data, in_ptr)
    
    # 3. Allocate memory for the pointer holding the output length
    out_len_ptr = malloc(store, 4)
    if out_len_ptr == 0:
        free(store, in_ptr)
        raise MemoryError("WASM malloc failed for out_len_ptr")

    # 4. Call the decrypt function
    # First call with out_ptr = 0 to get the required output buffer length
    decrypt_func(store, in_ptr, in_len, 0, out_len_ptr)
    
    # 5. Read the length of the decrypted data
    out_len_bytes = memory.read(store, out_len_ptr, out_len_ptr + 4)
    out_len = int.from_bytes(out_len_bytes, 'little')
    
    if out_len <= 0:
        free(store, in_ptr)
        free(store, out_len_ptr)
        raise ValueError("WASM decrypt function returned invalid output length.")
        
    # 6. Allocate memory for the output data
    out_ptr = malloc(store, out_len)
    if out_ptr == 0:
        free(store, in_ptr)
        free(store, out_len_ptr)
        raise MemoryError("WASM malloc failed for output buffer")

    # 7. Call the decrypt function again to retrieve the data
    decrypt_func(store, in_ptr, in_len, out_ptr, out_len_ptr)
    
    # 8. Read the decrypted data from WASM memory
    decrypted_bytes = memory.read(store, out_ptr, out_ptr + out_len)

    # 9. Free the allocated WASM memory
    free(store, in_ptr)
    free(store, out_ptr)
    free(store, out_len_ptr)
    
    # 10. Convert bytes into JSON string and parse
    decrypted_json_str = decrypted_bytes.decode('utf-8')
    
    # Try to find the end of the JSON object
    try:
        # Find the last closing brace
        last_brace = decrypted_json_str.rfind('}')
        if last_brace != -1:
            # Extract only the JSON part
            json_part = decrypted_json_str[:last_brace + 1]
            return json.loads(json_part)
        else:
            return json.loads(decrypted_json_str)
    except json.JSONDecodeError as e:
        print(f"JSON decode error: {e}")
        print(f"Full string: {decrypted_json_str}")
        raise


# --- Main Execution ---
if __name__ == "__main__":
    # Read the captcha.js file content
    with open("use strict;.txt", "r", encoding="utf-8") as f:
        js_code = f.read()

    # Data from your API captcha get response
    api_response_data = "rAAUABA2I2vWZSGBj7QCo2xa1XJfEaf+6LSAz5LYw8cHyBRlMvg3sjDsj+Vno561EFa6T5Q5pnEyQBii9iY9afW+EKuvqiJHJ5vkILhyMJkE9Px2cfgOuc+ibTHQ1gVMd7WVYkcIhJ+KRMN+afKTWY/BINV1fJ/RXNa3OsY3vR0aQTa+LXoXcCe9oa+nKADt8WGS+83IajQ1bGC5nrvxU0r4F1f31P+UqiQ4ln9TpMW5BjDs+YzkQwqcoZnEUMmR8vIYZlSPuNDaTgP/XYgOdm/x6cK/wM3CsoPBXWipKpWc83FJz+8G9EFHyL6mKlIZCXytFQWSP6EazUVYFyAK3bL3ZgUbnfhx2OcrNCbqt6mRJIqBdqy5JPGgzzg+zQ3mB9LAe58npBMhjJ+0j/bmJ8CouWxyxLcpaHZAxBCDQbw9Cw1GEgf7AzwFP7yP3NJq+W/VByYlTYXisWcwPxBw4ZBoL7AOq/RI5yO77hFtLQf3dpnymHgJnUxa3TFImrb0tC0JfKluiyvqOHbcgb6isp82JGBIo6nKtOLkJHABE5rwTybsR+DfnU5yWj7iVjlBw6Pqy5xFHDOBGVLNT7z0wOMTNekYUPPc+P+CxCAfrboN9NfUzmoaSh9s9fPSe1fgzcfmJDKEQjUvXQhIpv7YHn9vKe67vJWuf5HeV/e5olkH/y/IdJC3bS29yu6J3140wWqfBma7PYCSCDYrPcCSSMpTn/ZjtxfPZtQelcfeyZC6XDRjcmOxHiqGL9OBZChYd0HPW4NnVqgl/JUsSB3qVQDe2cFzczR+ctyPqfvE1fc9kzISnJigGZ/N+Nmglkn8+lh2vCOje48yLoaZGCevgkCvNOmjeLflUK2Tf48w1O+pYkUVMLzEMKoChpNJYhxs57QSX/J5mFpaeumF5atfQSDkxw8ejCb+NbkqIMGrEADh1fVf3mQC9gOgFEEETAzsFRFLXsT6uop8vFkQcVlyeN7+ocZS6ojeTUJEhs8sJ7sMUwcy2LkND2fK939OA5q+rLf+mYdKupgyrHGSL6uukSyDcisblyycTHL+ZHUrIXaXBtbMnqRTgJwItOneM4KuCwHld7ttQUtdxBs0hcXm5JCUhjA="
    try:
        # Step 1: Decode API data from Base64
        print("[1/5] Decoding API data from Base64...")
        encrypted_payload = base64.b64decode(api_response_data)
        print(f"      Encrypted payload length: {len(encrypted_payload)} bytes")

        # Step 2: Extract and decode WASM binary from JS file
        print("\n[2/5] Extracting and decoding WASM binary from captcha.js...")
        wasm_binary = extract_wasm_from_js(js_code)
        print(f"      WASM binary length: {len(wasm_binary)} bytes")

        # Step 3: Initialize WASM instance
        print("\n[3/5] Initializing WebAssembly instance...")
        try:
            wasm_store, wasm_instance = setup_wasm_instance(wasm_binary)
            print("      WASM instance created successfully.")
        except Exception as e:
            print(f"      WASM instantiation failed: {e}")
            raise

        # Step 4: Decrypt payload using the WASM module
        print("\n[4/5] Decrypting payload using WASM module...")
        decrypted_result = decrypt_data(wasm_store, wasm_instance, encrypted_payload)
        print("      Decryption successful.")
        
        # Print decrypted JSON result
        print("\n--- DECRYPTED JSON DATA ---")
        print(json.dumps(decrypted_result, indent=2))
        
        # Step 5: Extract image URLs
        print("\n[5/5] Extracting image URLs...")
        question_data = decrypted_result.get('question', {})
        question_url1 = question_data.get('url1')
        question_url2 = question_data.get('url2')
        
        if question_url1:
            print("\n--- CAPTCHA BACKGROUND IMAGE (question.url1) ---")
            print(f"URL: {question_url1}")
        else:
            print("\n[!] Could not find 'question.url1' in decrypted data.")
            
        if question_url2:
            print("\n--- CAPTCHA PUZZLE PIECE (question.url2) ---")
            print(f"URL: {question_url2}")
        else:
            print("\n[!] Could not find 'question.url2' in decrypted data.")
            
        # Also show backup URLs if available
        backup_url1 = question_data.get('backup_url1', [])
        backup_url2 = question_data.get('backup_url2', [])
        
        if backup_url1:
            print(f"\n--- BACKUP URLS FOR BACKGROUND IMAGE ---")
            for i, url in enumerate(backup_url1):
                print(f"  Backup {i+1}: {url}")
                
        if backup_url2:
            print(f"\n--- BACKUP URLS FOR PUZZLE PIECE ---")
            for i, url in enumerate(backup_url2):
                print(f"  Backup {i+1}: {url}")

    except Exception as e:
        print(f"\nAn error occurred: {e}")
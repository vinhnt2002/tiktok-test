const { encode } = require("./encode.js");
const { decode } = require("./decode.js");

console.log("=== TIKTOK X-GNARLY WORKING TEST ===\n");

// Test với dữ liệu từ code gốc của bạn
const testData = {
  queryString:
    "locale=en&language=en&oec_seller_id=7496300595204425991&aid=4068&app_name=i18n_ecom_shop&fp=verify_mf3n4g0f_TFPwCCUD_2Tiw_4gJL_8hIB_qmur8jy3hZFt&device_platform=web&cookie_enabled=true&screen_width=3456&screen_height=2234&browser_language=en-US&browser_platform=MacIntel&browser_name=Mozilla&browser_version=5.0%20(Macintosh%3B%20Intel%20Mac%20OS%20X%2010_15_7)%20AppleWebKit%2F537.36%20(KHTML%2C%20like%20Gecko)%20Chrome%2F126.0.0.0%20Safari%2F537.36&browser_online=true&timezone_name=America%2FLos_Angeles&msToken=c5DxdswwrCDHVnju_9DZwYo7dho5fA4IYza82QTFgUu72VxgwVYJN-xuAV-_IItNLzbI8hnnRK9ZQI2y-bZgtP2J1bUQKJUkfj9mxLUqrA2v9Q3kCK3xwEClNpD4UEx6nF4eAOk03g%3D%3D",
  body: '{"promotion_name":"namedptrai","period":{"start_time":"1756903800","end_time":"1757076600"},"display_channels":[1],"type_detail":9,"flash_sale_products":[],"promotion_limit_dimension":4,"check_strikethrough_price":true}',
};

console.log("1. Tạo X-Gnarly...");
const xGnarly = encode(testData);
console.log("✓ X-Gnarly:", xGnarly);
console.log();

console.log("2. Decode X-Gnarly...");
const decoded = decode(xGnarly);
console.log("✓ Decoded object:");
console.log(JSON.stringify(decoded, null, 2));
console.log();

console.log("3. Verify MD5 hashes...");
const crypto = require("crypto");
const queryHash = crypto
  .createHash("md5")
  .update(testData.queryString)
  .digest("hex");
const bodyHash = crypto.createHash("md5").update(testData.body).digest("hex");
const userAgentHash = crypto
  .createHash("md5")
  .update(testData.userAgent)
  .digest("hex");

console.log("✓ Query MD5 match:", decoded["3"] === queryHash);
console.log("✓ Body MD5 match:", decoded["4"] === bodyHash);
console.log("✓ UserAgent MD5 match:", decoded["5"] === userAgentHash);
console.log();

console.log("4. Tạo URL cuối cùng...");
const baseUrl =
  "https://seller-us.tiktok.com/api/v1/promotion/flash_sale/create";
const urlWithGnarly = `${baseUrl}?${testData.queryString}&X-Gnarly=${xGnarly}`;
console.log("✓ URL với X-Gnarly:");
console.log(urlWithGnarly);
console.log();

console.log("=== TEST THÀNH CÔNG ===");
console.log("Bạn có thể sử dụng X-Gnarly này trong request đến TikTok API!");

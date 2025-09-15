const { sleep } = require("../../../old_/src/status_product");
const ProductService = require("../../services/ProductService");
const TiktokService = require("../../services/TikTokService");
const PromotionService = require("../../services/VinhPromotionService");
const { timeNow, oneHourAgo } = require("../../../data/constant");
const { updateProductStatus } = require("../product/updateProduct");
const qs = require("qs");
const {
  FLASHSALE_TIME_UPDATE_MAIN_VINH,
  TIME_NEED_TO_UPDATE_MAIN_VINH,
  VINH_FLASHSALE_TIME,
  configUser,
} = require("../../config/config");
const { init_fetch } = require("../../../lib/instance");
const getStartEndTimePromotionErr = require("../../utils/getStartEndTimePromotionErr");
const { encode } = require("./encode");
const db = require("../../../lib/db");

// Helper function for consistent logging
function log(message, shopEmail = "", level = "INFO") {
  console.log(
    `[${level}] ${shopEmail ? `[${shopEmail}]` : ""} ${message}`
  );
}

class PromotionControllerCookie {
  constructor(shop, index, db_) {
    this.shop = shop;
    this.index = index;
    // console.log(shop.app_secrect,shop.app_key)
    this.tiktokService = new TiktokService(shop);
    this.productService = new ProductService(this.tiktokService);
    this.promotionService = new PromotionService(this.tiktokService);
    this.time_sleep = 1000;
    this.activityId = null;
    this.db = db_ ?? db;
    this.promotion_ids = {};
    this.soldTooFast = this.shop.email.includes("mendozaetefany278");
    this.specialShop3 =
      this.shop.email === "kayleedzqq24@sweatshirtbeautyshop.store";
    this.specialShop4 = this.shop.email.includes("fasasiblessing911");

    this.specialShop = this.shop.email.includes(
      "tatianabrandimarte931"
    );
    this.specialShop2 = this.shop.email.includes("zubervibhandik249");
    this.isCustomeFs = this.shop.email.includes(
      "mendozaetefany278@classroomprojector.shop"
    );
    this.no1stOrder =
      this.shop?.total_orders === 0 || !this.shop?.total_orders;
    this.isMem =
      [
        ...configUser.member_role,
        configUser.team_leader_role,
      ].includes(this.shop.group_name) &&
      !this.shop?.date?.share90ver3;
    this.isVinh = this.shop.email.includes("vinh@");

    this.test30Fs = !!this.shop?.date?.test30percentFs;

    if (this.shop.project == "owner") {
      this.TIME_NEED_TO_UPDATE_MAIN = TIME_NEED_TO_UPDATE_MAIN_VINH;
      this.FLASHSALE_TIME_UPDATE_MAIN =
        FLASHSALE_TIME_UPDATE_MAIN_VINH;
    } else {
      this.TIME_NEED_TO_UPDATE_MAIN = TIME_NEED_TO_UPDATE_MAIN_VINH;
      this.FLASHSALE_TIME_UPDATE_MAIN =
        FLASHSALE_TIME_UPDATE_MAIN_VINH;
    }
  }

  async init() {
    try {
      // Parse existing signature parameters
      const params = qs.parse(this.shop.params.signature);

      delete params["X-Bogus"];
      delete params._signature;
      delete params["X-Gnarly"]; 

      // Create base query string without signature
      const baseQueryString = qs.stringify(params);
      
      // Generate X-Gnarly signature
      const xGnarly = this.generateXGnarly(baseQueryString, {});

      // Add X-Gnarly to parameters
      params["X-Gnarly"] = xGnarly;
      this.shop.params.signature = qs.stringify(params);

      log(`Generated X-Gnarly signature: ${xGnarly}`, this.shop.email, "INFO");

      this.axios = await init_fetch(this.shop);

      // Update shop promotion check timestamp
      try {
        await this.db.shops.updateOne(
          { _id: this.shop._id },
          {
            $set: {
              "date.promotionCheck": Math.floor(Date.now() / 1000),
            },
          }
        );
      } catch (error) {
        log(`Error updating promotion check timestamp: ${error.message}`, this.shop.email, "WARNING");
      }
    } catch (error) {
      log(
        `Error during initialization: ${error.message}`,
        this.shop.email,
        "ERROR"
      );
      throw error;
    }
  }


 

  async getEligibleProducts() {
    return this.db.products
      .aggregate([
        {
          $match: {
            "info.actions": { $in: [9, null] },
            shop_id: this.shop._id,
            pre_build_product_id: { $ne: null },
            "process.step": 10,
            $or: [
              { promotion: null },
              { "promotion.name": "PLATFORM_DEACTIVATED" },
              { "promotion.end_time": { $lt: Date.now() / 1000 } },
              { "promotion.end_time": null },
            ],
          },
        },
        {
          $sort: {
            update_flash: 1,
          },
        },
        {
          $project: {
            promotion: 1,
            version: 1,
            pre_build_product_id: 1,
            shop_id: 1,
            pc: 1,
            niche: 1,
            buyers_cnt: 1,
            item_sold_cnt: 1,
            side: 1,
          },
        },
      ])
      .toArray();
  }

  async getEligibleProductsForUpadte() {
    const products = await this.db.products
      .aggregate([
        {
          $match: {
            "info.actions": { $in: [9, null] },
            shop_id: this.shop._id,
            pre_build_product_id: { $ne: null },
            "process.step": 10,
            "promotion.promotion_id": {
              $ne: null,
            },
            "promotion.end_time": {
              $lt: timeNow() + this.TIME_NEED_TO_UPDATE_MAIN,
              $gt: timeNow(),
            },
          },
        },
        // { $limit: 1 },
        {
          $sort: {
            "promotion.end_time": 1,
          },
        },
        {
          $project: {
            promotion: 1,
            pre_build_product_id: 1,
            shop_id: 1,
            pc: 1,
            side: 1,
            buyers_cnt: 1,
            item_sold_cnt: 1,
          },
        },
      ])
      .toArray();

    log(
      `Found ${products.length} products eligible for update`,
      this.shop.email,
      "INFO"
    );

    return products;
  }



  async processProducts(productsAll) {
    log(
      `Processing ${productsAll.length} products`,
      this.shop.email,
      "INFO"
    );

    await this.db.shops.updateOne(
      {
        _id: this.shop._id,
      },
      {
        $set: {
          promotion_count: productsAll.length,
        },
      }
    );

    if (productsAll.length === 0) {
      return;
    }

    // 🚀 RATE LIMIT OPTIMIZATION: Reduce batch size to minimize API stress
    const bash_size = 1;
    let batchCount = 0;
    let totalProcessed = 0;
    let totalSuccesses = 0;

    log(
      `📊 Starting to process ${productsAll.length} products with enhanced rate limiting`,
      this.shop.email,
      "INFO"
    );

    for (let i = 0; i < productsAll.length; i = i + bash_size) {
      batchCount++;
      const products = (
        await Promise.all(
          productsAll
            .slice(i, i + bash_size)
            .map(async (product, index) => {
              try {
                await sleep(index * 100);

                const r = await this.productService.getProduct(
                  product.pre_build_product_id
                );

                if (r.code !== 0) {
                  return false;
                }

                const check = await updateProductStatus(
                  product,
                  r.data
                );

                if (check) {
                  return await this.processProduct(product, r.data);
                } else {
                  return false;
                }
              } catch (error) {
                this.handleError(error);
                return false;
              }
            })
        )
      ).filter((e) => e);

      if (products.length == 0) {
        continue;
      }

      log(
        `🎯 BATCH ${batchCount}: ${products.length} products ready for promotion API call`,
        this.shop.email,
        "INFO"
      );

      // 🚀 SMART DELAY: Progressive delay based on batch number to reduce rate limiting
      const baseDelay = 8000; // 8 seconds base
      const progressiveDelay = Math.min(batchCount * 2000, 15000); // Up to 15s extra for later batches
      const totalDelay = baseDelay + progressiveDelay;

      log(
        `⏳ Waiting ${
          totalDelay / 1000
        }s before API call (batch ${batchCount})`,
        this.shop.email,
        "INFO"
      );
      await sleep(totalDelay);
      const data = {
        display_channels: [1],
        effective_time_type: 1,
        flash_sale_products: [],
        // period: {
        //   start_time: this.update_pro.start_time.slice(0, -3),
        //   end_time: this.update_pro.end_time.slice(0, -3),
        // },
        promotion_limit_dimension: 1,
        remove_product_ids: [],
        remove_sku_ids: [],
      };

      if (!this.update_pro) {
        const start_time = timeNow() + 2 * 60;
        // const end_time = start_time + this.FLASHSALE_TIME_UPDATE_MAIN;
        const end_time = start_time + VINH_FLASHSALE_TIME;
        data.promotion_name = `${start_time} ${end_time} ${JSON.stringify(
          products?.[0]?.product_id
        )} `;
        data.period = {
          start_time: start_time.toString(),
          end_time: end_time.toString(),
        };
      } else {
        data.promotion_id = this.update_pro.id;
        data.promotion_name = this.update_pro.name;
        data.period = {
          start_time: this.update_pro.start_time.slice(0, -3),
          end_time: this.update_pro.end_time.slice(0, -3),
        };
      }

      //       return

      // data.period.end_time = (data.period.start_time + FLASHSALE_TIME).toString();
      // data.period.start_time = data.period.start_time.toString();
      // data.promotion_name = `${data.period.start_time} ${data.period.end_time}`;
      data.flash_sale_products = products;

      // Generate fresh X-Gnarly for this specific request
      const params = qs.parse(this.shop.params.signature);
      delete params["X-Gnarly"]; // Remove old X-Gnarly
      const baseQueryString = qs.stringify(params);
      
      const xGnarly = this.generateXGnarly(baseQueryString, data);

      // Add fresh X-Gnarly to parameters
      params["X-Gnarly"] = xGnarly;
      const finalQueryString = qs.stringify(params);

      const endpoint = `/api/v1/promotion/flash_sale/${
        this.update_pro ? "update" : "create"
      }?${finalQueryString}`;

      log(`🔐 Generated fresh X-Gnarly for batch ${batchCount}: ${xGnarly}`, this.shop.email, "INFO");

      let r = await this.axios.post(endpoint, data);

      log(
        `🚀 BATCH API RESPONSE: ${products.length} products sent - Code: ${r.data.code}, Message: ${r.data.message}`,
        this.shop.email,
        r.data.code === 0 ? "INFO" : "ERROR"
      );

      // 🔄 SMART RETRY LOGIC for Rate Limiting với Exponential Backoff
      let retryCount = 0;
      const maxRetries = 4; // Increased retries

      while (r.data.code === 17003156 && retryCount < maxRetries) {
        retryCount++;
        // 📈 EXPONENTIAL BACKOFF: 30s -> 60s -> 120s -> 180s
        const exponentialDelay = 30000 * Math.pow(2, retryCount - 1);
        const jitter = Math.random() * 5000; // 0-5s random jitter
        const waitTime = Math.min(exponentialDelay + jitter, 180000); // Max 3 minutes

        log(
          `⏳ Rate limited (attempt ${retryCount}/${maxRetries}), using exponential backoff: ${Math.round(
            waitTime / 1000
          )}s...`,
          this.shop.email,
          "WARNING"
        );
        await sleep(waitTime);

        log(
          `🔄 RETRY ${retryCount}: Sending batch again...`,
          this.shop.email,
          "INFO"
        );
        
        // Generate fresh X-Gnarly for retry
        const retryParams = qs.parse(this.shop.params.signature);
        delete retryParams["X-Gnarly"];
        const retryBaseQueryString = qs.stringify(retryParams);
        
        const retryXGnarly = this.generateXGnarly(retryBaseQueryString, data);
        
        retryParams["X-Gnarly"] = retryXGnarly;
        const retryFinalQueryString = qs.stringify(retryParams);
        
        const retryEndpoint = `/api/v1/promotion/flash_sale/${
          this.update_pro ? "update" : "create"
        }?${retryFinalQueryString}`;
        
        log(`🔐 Generated fresh X-Gnarly for retry ${retryCount}: ${retryXGnarly}`, this.shop.email, "INFO");
        
        r = await this.axios.post(retryEndpoint, data);

        log(
          `🔄 RETRY ${retryCount} RESULT: Code: ${r.data.code}, Message: ${r.data.message}`,
          this.shop.email,
          r.data.code === 0 ? "INFO" : "WARNING"
        );
      }

      if (r.data.code === 17003156 && retryCount >= maxRetries) {
        log(
          `❌ Max retries (${maxRetries}) reached for rate limiting. Skipping this batch.`,
          this.shop.email,
          "ERROR"
        );
        continue;
      }

      if (r.data.code == 17003128) {
        const check_err = getStartEndTimePromotionErr(r.data);
        // if (!!check_err.invalid) {
        //   console.log(check_err.invalid.map((e) => e.invalid_reason));
        // }
        if (check_err.valid.length > 0) {
          totalSuccesses += check_err.valid.length;
          log(
            `📋 PARTIAL SUCCESS: ${check_err.valid.length}/${products.length} products created promotion successfully (Code 17003128)`,
            this.shop.email,
            "INFO"
          );

          // const promotion_id = this.promotion_ids[`${}`]
          /// const buldudate
          const updateBulk = check_err.valid.map((product) => {
            const promotion_id =
              this.promotion_ids[
                `${product.start_time} ${product.end_time}`
              ];
            return {
              updateOne: {
                filter: { pre_build_product_id: product.product_id },
                update: {
                  $set: {
                    promotion: {
                      promotion_id,
                      start_time: product.start_time,
                      end_time: product.end_time,
                    },
                  },
                },
              },
            };
          });
          if (updateBulk.length > 0) {
            await this.db.products.bulkWrite(updateBulk);
          }
        }
      }
      // console.log(r.data.data.promotion_id)
      if (r.data.code == 0 && r.data?.data?.promotion_id) {
        totalSuccesses += products.length;
        log(
          `✅ BATCH SUCCESS: Promotion created successfully for ${products.length} products! (ID: ${r.data.data.promotion_id})`,
          this.shop.email,
          "INFO"
        );

        const updateBulk = products.map((product) => {
          return {
            updateOne: {
              filter: { pre_build_product_id: product.product_id },
              update: {
                $set: {
                  promotion: {
                    promotion_id: r.data.data.promotion_id,
                    start_time: parseInt(data.period.start_time),
                    end_time: parseInt(data.period.end_time),
                  },
                },
              },
            },
          };
        });
        if (updateBulk.length > 0) {
          await this.db.products.bulkWrite(updateBulk);
        }

        // console.log(data)
      } else if (r.data.code !== 0) {
        log(
          `❌ BATCH FAILED: Promotion API failed for ${products.length} products - Code: ${r.data.code}, Message: ${r.data.message}`,
          this.shop.email,
          "ERROR"
        );
      }

      totalProcessed += products.length;

      // 📊 Progress update every 5 batches
      if (batchCount % 5 === 0) {
        const successRate = Math.round(
          (totalSuccesses / totalProcessed) * 100
        );
        log(
          `📊 Progress: Processed ${totalProcessed}/${productsAll.length} products, ${totalSuccesses} successes (${successRate}%)`,
          this.shop.email,
          "INFO"
        );
      }
    }

    // 🎊 FINAL SUMMARY
    const finalSuccessRate = Math.round(
      (totalSuccesses / productsAll.length) * 100
    );
    log(
      `🎊 PROCESSING COMPLETED: ${totalSuccesses}/${productsAll.length} products successfully processed (${finalSuccessRate}% success rate) in ${batchCount} batches`,
      this.shop.email,
      "INFO"
    );
  }

  async processProduct(product, item) {
    // await sleep(1000);

    if (item.status !== "ACTIVATE") {
      let end_time = timeNow() + 86400 * 10;
      if (item.status == "PENDING") {
        end_time = timeNow() + 3600;
      }

      await this.db.products.updateOne(
        { _id: product._id },
        {
          $set: {
            promotion: {
              name: item.status,
              end_time,
            },
          },
        }
      );
      return false;
    }

    if (item.skus && item.skus.length > 0) {
      // await sleep(1000)
      let pro = this.createPromotionProduct(item, product);
      // console.log(pro)
      // process.exit()
      return pro;

      let r = await this.axios.post(
        "/api/v1/promotion/flash_sale/create",
        pro
        // {
        //   headers: {
        //     "X-Secsdk-Csrf-Token":
        //       "000100000001595ef4bb0229ab6bb64d56f408fd2244ce00c3e01a4cdcc1c3a21a08636c7f8718020f5baf5cceb4",
        //   },
        //   Referer:""
        // }
      );
      console.log(r.data);
      return;
      let data = await this.promotionService.updateActivityProduct(
        this.activityId,
        [pro]
      );

      if (data.code === 17029025) {
        console.log("need_create_activity");
        this.activityId = await this.get_activity();
        data = await this.promotionService.updateActivityProduct(
          this.activityId,
          [pro]
        );
      }
      await this.updatePromotion(product, item, data);
    }
    return false;
  }

  createPromotionProduct(item, product) {
    // const max_ = Math.max(
    //   ...item.skus.map((e) => e.inventory[0]?.quantity ?? 0)
    // );

    const validSkus = item.skus
      .map((sku, index) => {
        if (!sku.inventory[0]?.quantity) {
          return 0;
        }

        let discount;
        const sku_name = sku.sales_attributes
          .map((e) => e.value_name)
          .join("-");

        const skuCheck = sku_name?.toLowerCase();
        const checkTypeDiscount = skuCheck.includes("comfort")
          ? 60
          : skuCheck.includes("youth")
          ? 60
          : skuCheck.includes("hoodie") ||
            skuCheck.includes("sweatshirt")
          ? 65
          : 57;

        discount =
          // this.test30Fs            ? 40:
          this.specialShop4
            ? 45
            : this.specialShop3
            ? 40
            : this.specialShop
            ? 30
            : this.specialShop2
            ? 40
            : this.no1stOrder
            ? 60
            : this.soldTooFast
            ? 50
            : this.isMem && !this.isVinh
            ? 60
            : checkTypeDiscount;

        // console.log(discount, "discount for shop applied");
        // return;

        // console.log(discount)
        let discountedPrice =
          sku.price.tax_exclusive_price -
          (sku.price.tax_exclusive_price * discount) / 100;
        discountedPrice = discountedPrice.toFixed(2); // Round to 2 decimals

        return {
          discount_percentage: discountedPrice,
          estimated_discounted_price_range: {
            lowest_price: `$${discountedPrice}`,
            highest_price: `$${discountedPrice}`,
            lowest_price_value: discountedPrice,
            highest_price_value: discountedPrice,
          },
          fixed_price: `$${discountedPrice}`,
          fixed_price_value: discountedPrice,
          flash_sale_price: discountedPrice,
          in_promotion: true,
          inventory_quantity: sku.inventory[0].quantity,
          old_in_promotion: true,
          product_id: product.pre_build_product_id,
          in_promotion: true,
          sale_price_range: {
            lowest_price: `$${sku.price.tax_exclusive_price}`,
            highest_price: `$${sku.price.tax_exclusive_price}`,
            lowest_price_value: sku.price.tax_exclusive_price,
            highest_price_value: sku.price.tax_exclusive_price,
          },
          sku_id: sku.id,
          sku_name,

          // product_status: 4,
          // unavailableInfo: {},
          // priceDiscountValue: discount.toString(),

          // total_purchase_limit: {
          //   limit_dimension: sku.inventory[0].quantity,
          //   purchase_max_quantity: sku.inventory[0].quantity,
          // },
          // fixed_price_value: discountedPrice,
          // flash_sale_price: discountedPrice,
        };
      })
      .filter((e) => e != 0);

    return {
      flash_sale_price: "0",
      product_id: product.pre_build_product_id,
      skus: validSkus,
    };
  }



  async handleError(error) {
    log(`Handling error: ${error.message}`, this.shop.email, "ERROR");
    await sleep(1000);
  }

  /**
   * Generate X-Gnarly signature for TikTok API requests
   * @param {string} queryString - Base query string without X-Gnarly
   * @param {object} body - Request body data
   * @returns {string} X-Gnarly signature
   */
  generateXGnarly(queryString, body = {}) {
    try {
      const xGnarly = encode({
        queryString: queryString,
        body: JSON.stringify(body),
        userAgent: this.shop.UA || this.shop.user_agent || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
      });
      
      log(`🔐 Generated X-Gnarly: ${xGnarly}`, this.shop.email, "DEBUG");
      return xGnarly;
    } catch (error) {
      log(`Error generating X-Gnarly: ${error.message}`, this.shop.email, "ERROR");
      throw error;
    }
  }

 

  async runNewPromotion() {
    const productsAll = await this.getEligibleProducts();

    if (productsAll.length == 0) {
      return;
    }

    // return;
    await this.processProducts(productsAll);
  }
}

module.exports = PromotionControllerCookie;

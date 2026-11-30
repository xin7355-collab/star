// 自動產生，請勿手改：node scripts/gen-career-ids.mjs（tests/career-ids.test.js 檢查和職業目錄同步）。
// 名單驗證用的工作代號與選項值：載入名單時不必下載整份職業目錄（約 86KB gzip），打開「工作與未來方向」才載入。

/** 有效的工作代號（常見工作＋官方細類，共 499 個，含學生、待業這類狀態） */
export const JOB_IDS = new Set([
  "swe", "data", "ai_eng", "security", "it_admin", "product", "tester", "uiux", "ai_builder", "process", "qa",
  "pmc", "operator", "hw_rd", "owner", "manager", "project", "admin", "cs", "hr", "purchase", "sales",
  "marketing", "ecom", "pr", "retail", "realestate", "insurance", "accountant", "finance_mgr", "tax", "banker",
  "advisor", "analyst", "graphic", "interior", "video", "illustrator", "game", "photographer", "creator",
  "editor", "teacher", "tutor", "trainer", "researcher", "preschool", "doctor", "nurse", "pharmacist",
  "therapist", "medtech", "caregiver", "nutritionist", "psych", "social", "civil", "translator", "lawyer",
  "police", "chef", "barista", "event", "restaurant", "hotel", "beauty", "fitness", "civil_eng", "electrician",
  "mechanic", "machinist", "logistics", "trade", "driver", "aviation", "performer", "musician", "writer",
  "farmer", "pet", "freelancer", "startup", "shop", "stall_wear", "stall_jewelry", "stall_3c", "stall_goods",
  "stall_plant", "stall_pet", "stall_game", "stall_craft", "stall_food", "stall_drink", "hawker", "mil_comm",
  "mil_admin", "mil_logi", "mil_fin", "mil_pol", "mil_med", "mil_eng", "mil_mech", "mil_avia", "mil_ship",
  "mil_intel", "mil_combat", "mil_pilot", "mil_train", "cga_patrol", "cga_ship", "cga_police", "pol_patrol",
  "pol_crime", "pol_office", "fire_staff", "student", "jobless", "homemaker", "retired", "1111", "1112", "1113",
  "1120", "1211", "1212", "1219", "1221", "1222", "1223", "1310", "1321", "1322", "1323", "1324", "1330",
  "1341", "1342", "1343", "1344", "1345", "1349", "1411", "1412", "1420", "1491", "1499", "2111", "2112",
  "2113", "2114", "2120", "2131", "2132", "2133", "2141", "2142", "2143", "2144", "2145", "2146", "2149",
  "2151", "2152", "2153", "2161", "2162", "2163", "2171", "2172", "2173", "2210", "2220", "2230", "2240",
  "2250", "2260", "2291", "2292", "2293", "2294", "2295", "2299", "2310", "2320", "2331", "2332", "2340",
  "2391", "2392", "2393", "2394", "2395", "2399", "2411", "2412", "2421", "2422", "2431", "2432", "2433",
  "2434", "2511", "2512", "2513", "2519", "2521", "2522", "2523", "2529", "2611", "2612", "2613", "2619",
  "2621", "2622", "2631", "2632", "2633", "2634", "2635", "2636", "2641", "2642", "2643", "2651", "2652",
  "2653", "2654", "2655", "2656", "2659", "3111", "3112", "3113", "3114", "3115", "3116", "3117", "3118",
  "3119", "3121", "3122", "3123", "3131", "3132", "3133", "3134", "3135", "3139", "3141", "3142", "3151",
  "3152", "3153", "3154", "3155", "3211", "3212", "3213", "3214", "3220", "3230", "3240", "3291", "3292",
  "3293", "3294", "3295", "3296", "3299", "3311", "3312", "3313", "3314", "3315", "3321", "3322", "3323",
  "3324", "3331", "3332", "3333", "3334", "3339", "3341", "3342", "3351", "3352", "3353", "3354", "3355",
  "3359", "3411", "3412", "3413", "3421", "3422", "3431", "3432", "3433", "3439", "3511", "3512", "3513",
  "3514", "3521", "3522", "4110", "4120", "4130", "4211", "4212", "4213", "4214", "4221", "4222", "4223",
  "4224", "4225", "4229", "4311", "4312", "4321", "4322", "4323", "4910", "4991", "4992", "4993", "4994",
  "4995", "4999", "5111", "5112", "5113", "5120", "5131", "5139", "5140", "5151", "5152", "5159", "5191",
  "5192", "5193", "5194", "5199", "5211", "5212", "5220", "5230", "5291", "5292", "5293", "5294", "5295",
  "5296", "5299", "5310", "5320", "5401", "5402", "5403", "5404", "5409", "6010", "6021", "6022", "6023",
  "6029", "6030", "6040", "6051", "6052", "6053", "7111", "7112", "7113", "7114", "7119", "7121", "7122",
  "7123", "7124", "7125", "7126", "7127", "7131", "7132", "7211", "7212", "7213", "7214", "7215", "7221",
  "7222", "7223", "7224", "7231", "7232", "7233", "7234", "7311", "7312", "7313", "7314", "7315", "7316",
  "7317", "7318", "7319", "7321", "7322", "7323", "7411", "7412", "7413", "7421", "7429", "7911", "7912",
  "7913", "7914", "7915", "7919", "7921", "7922", "7923", "7931", "7932", "7933", "7934", "7935", "7991",
  "7992", "7993", "7994", "7999", "8111", "8112", "8113", "8114", "8121", "8122", "8131", "8132", "8139",
  "8141", "8142", "8143", "8151", "8152", "8153", "8154", "8155", "8156", "8157", "8159", "8160", "8171",
  "8172", "8191", "8192", "8193", "8199", "8201", "8202", "8209", "8311", "8312", "8321", "8322", "8331",
  "8332", "8341", "8342", "8343", "8349", "8350", "9111", "9112", "9191", "9192", "9199", "9201", "9202",
  "9203", "9311", "9312", "9320", "9330", "9401", "9402", "9501", "9502", "9901", "9902", "9909", "0100",
]);
/** 狀態（學生、待業中…）：可以是「現在」，不能當「想做的工作」 */
export const STATUS_IDS = new Set([
  "student", "jobless", "homemaker", "retired",
]);
/** 技能代號（95 個） */
export const SKILL_IDS = new Set([
  "pc_repair", "network", "server", "cloud", "infosec", "programming", "web", "app_ai", "data_analysis",
  "database", "office", "ai_tools", "helpdesk", "radio_op", "radio_maint", "telecom", "electronics",
  "soldering", "satcom", "weak_current", "electrical", "hvac", "mech_repair", "vehicle", "welding", "cnc",
  "plc", "carpentry", "construction", "drive_car", "drive_heavy", "forklift", "heavy_machine", "boat",
  "marine_engine", "drone", "english", "japanese", "other_lang", "taiwanese", "docs", "leadership",
  "project_mgmt", "planning", "hr_skill", "supply", "procurement", "quality", "safety", "sales_skill",
  "customer", "negotiation", "ecom_skill", "marketing_skill", "speaking", "design", "video_edit", "photo",
  "writing", "drawing", "music_skill", "crafts", "accounting", "tax_skill", "investing", "law_skill",
  "insurance_skill", "first_aid", "nursing", "elder_care", "child_care", "counseling", "fitness_skill",
  "nutrition_skill", "teaching", "coaching", "curriculum", "cooking", "baking", "beverage", "cleaning",
  "beauty_skill", "pet_skill", "patrol", "ops_center", "rescue", "diving", "firefighting", "investigation",
  "farming", "fishing_skill", "command", "equipment", "drill_plan", "intel",
]);
/** 證照代號（86 個） */
export const CERT_IDS = new Set([
  "tc_pc", "tc_net", "tc_soft_app", "tc_soft_dev", "tc_ie", "tc_de", "tc_telecom", "tc_wiring", "tc_ind_wiring",
  "tc_hvac", "tc_plumbing", "tc_car", "tc_moto", "tc_weld", "tc_cnc", "tc_cad", "tc_forklift", "tc_crane",
  "tc_excavator", "tc_cook", "tc_baking", "tc_beverage", "tc_beauty", "tc_babysit", "tc_caregiver",
  "tc_account", "tc_store", "tc_employment", "tc_funeral", "tc_safety_mgr", "tc_safety", "comptia_a",
  "comptia_net", "comptia_sec", "ccna", "cloud_cert", "linux_cert", "sec_pro", "ipas", "mos", "pmp", "ham",
  "gmdss_goc", "gmdss_roc", "boat_license", "seafarer", "drone_license", "dl_moto", "dl_car_pro", "dl_truck",
  "dl_bus", "dl_trailer", "toeic", "gept", "ielts", "jlpt", "other_lang_cert", "emt", "first_aid_cert",
  "lifeguard", "diving_cert", "safety_supervisor", "fire_manager", "securities", "sitca", "insurance_life",
  "insurance_prop", "trust", "financial_planner", "credit", "re_agent", "re_broker", "land_agent", "bookkeeper",
  "cpa", "lawyer_lic", "engineer_lic", "architect_lic", "med_lic", "social_worker_lic", "psych_lic",
  "teacher_lic", "chinese_teach", "guide_lic", "civil_exam", "adobe",
]);
/** 各選單可以存的值 */
export const OPTIONS = {
  tenure: [
    "lt1", "1-3", "3-5", "5-10", "gt10",
  ],
  priority: [
    "fit", "income", "stable", "freedom", "balance",
  ],
  runway: [
    "none", "half", "year",
  ],
  mode: [
    "office", "shift", "field", "station", "remote", "flex",
  ],
  service: [
    "mil", "police", "civil", "contract",
  ],
  org: [
    "army", "navy", "airforce", "marine", "mp", "mnd", "cga", "reserve", "other",
  ],
  rank: [
    "enlisted", "nco", "officer",
  ],
  svcYears: [
    "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19",
    "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30", "31", "32", "33", "34", "35", "36", "37",
    "38", "39", "40",
  ],
  edu: [
    "jh", "hs", "jc", "ba", "ma", "phd",
  ],
  major: [
    "it", "ee", "me", "civil", "sci", "med", "biz", "lang", "law", "edu", "social", "art", "hosp", "agri", "mil",
    "police", "sport", "other",
  ],
  study: [
    "lt3", "3-7", "7-15", "gt15",
  ],
  when: [
    "soon", "year", "later", "explore",
  ],
};
/** 數量上限：想做的工作、技能、證照 */
export const LIMITS = { targets: 3, skills: 40, certs: 30 };

// AgroDash AI Agronomist & Government Scheme Eligibility Engine

const KNOWLEDGE_RULES = [
  {
    id: 'nitrogen_yellowing',
    keywords: ['yellow', 'chlorosis', 'pale', 'nitrogen', 'stunted', 'weak', 'urea', 'leaf'],
    diagnosisTitle: 'Nitrogen & Micronutrient Deficiency Detected',
    severity: 'Moderate',
    confidence: 94,
    summary:
      'Lower-leaf yellowing and slowed vegetative growth strongly indicate acute Nitrogen/Zinc deficiency, common during peak tillering and vegetative expansion.',
    actionPlan: [
      'Foliar spray Nano Urea Liquid (4 ml per liter of water) in early morning or late afternoon.',
      'Supplement with Zinc & Boron Soil Health Micronutrient Booster at 250g per acre.',
      'Avoid waterlogging for 48 hours after foliar application to maximize stomatal uptake.',
    ],
    productSkus: ['AG-UREA-01', 'AG-MICRO-06'],
    schemeCodes: ['SHC', 'PM-KISAN'],
  },
  {
    id: 'pest_bollworm',
    keywords: ['worm', 'bollworm', 'pest', 'insect', 'aphid', 'hole', 'chew', 'caterpillar', 'whitefly', 'borer'],
    diagnosisTitle: 'Active Chewing / Sucking Pest Infestation Alert',
    severity: 'High',
    confidence: 96,
    summary:
      'Holes in leaves/bolls or sap-sucking colonies indicate rapid bollworm/aphid pressure. Immediate intervention within 24 hours prevents 18–30% yield loss.',
    actionPlan: [
      'Apply Emamectin Benzoate 5% SG targeted spray (80g per acre in 200L water) for rapid knockdown.',
      'Follow up 5 days later with Cold-Pressed Neem Oil 1500 PPM bio-repellent to disrupt egg-laying cycles.',
      'Document crop damage photos with your Personal Supervisor to keep PMFBY crop insurance coverage active.',
    ],
    productSkus: ['AG-PEST-04', 'AG-NEEM-03'],
    schemeCodes: ['PMFBY', 'PKVY'],
  },
  {
    id: 'fungal_blight',
    keywords: ['spot', 'blight', 'fungus', 'mildew', 'rot', 'rust', 'mold', 'brown', 'black'],
    diagnosisTitle: 'Fungal Leaf Blight / Powdery Mildew Risk',
    severity: 'High',
    confidence: 91,
    summary:
      'Brown/black necrotic lesions or powdery patches during humid spells signal early fungal blight spread across the canopy.',
    actionPlan: [
      'Spray Neem Oil Organic Bio-Fungicide (3 ml/L) immediately across affected rows and buffer borders.',
      'Strengthen plant immunity with balanced NPK 19:19:19 foliar nutrition.',
      'Switch from flood watering to controlled drip irrigation to reduce canopy humidity.',
    ],
    productSkus: ['AG-NEEM-03', 'AG-NPK-02'],
    schemeCodes: ['PMFBY', 'SHC'],
  },
  {
    id: 'drought_irrigation',
    keywords: ['dry', 'drought', 'water', 'wilting', 'drip', 'solar', 'pump', 'heat', 'moisture', 'irrigation'],
    diagnosisTitle: 'Moisture Stress & Irrigation Efficiency Advisory',
    severity: 'Moderate',
    confidence: 93,
    summary:
      'Midday leaf curling and dry root-zone soil point to uneven irrigation efficiency. Drip micro-irrigation cuts water usage by up to 45%.',
    actionPlan: [
      'Repair or expand lateral lines using our Portable Drip Irrigation Repair Kit (10-min delivery).',
      'Apply NPK 19:19:19 fertigation to help roots recover osmotic balance.',
      'Connect with your Personal Supervisor to apply for PM-KUSUM (up to 60% subsidy on solar water pumps).',
    ],
    productSkus: ['AG-DRIP-05', 'AG-NPK-02'],
    schemeCodes: ['PM-KUSUM', 'KCC'],
  },
  {
    id: 'sowing_yield',
    keywords: ['seed', 'sow', 'plant', 'yield', 'flower', 'harvest', 'boost', 'fertilizer', 'npk', 'growth'],
    diagnosisTitle: 'High-Yield Sowing & Balanced Nutrition Plan',
    severity: 'Advisory',
    confidence: 92,
    summary:
      'Optimizing seed vigor and balanced N-P-K flowering nutrition increases marketable harvest weight by 15–22% across irrigated and rainfed plots.',
    actionPlan: [
      'Use certified Climate-Resilient Hybrid Seed Pack treated for early root vigor.',
      'Schedule NPK 19:19:19 water-soluble feeding at 25 and 45 days post-sowing.',
      'Apply for Kisan Credit Card (4% effective interest) via your Supervisor for seasonal input financing.',
    ],
    productSkus: ['AG-SEED-07', 'AG-NPK-02'],
    schemeCodes: ['KCC', 'PM-KISAN'],
  },
];

export function analyzeCropQuery(query, farmerProfile, products = []) {
  const q = String(query || '').toLowerCase();
  let bestRule = KNOWLEDGE_RULES[4]; // default yield/nutrition advisory
  let bestHits = 0;

  for (const rule of KNOWLEDGE_RULES) {
    let hits = 0;
    for (const kw of rule.keywords) {
      if (q.includes(kw)) hits += 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestRule = rule;
    }
  }

  const acres = Number(farmerProfile?.land_acres || 2);
  const crop = farmerProfile?.primary_crop || 'your field crop';
  const recommendedProducts = products.filter((p) => bestRule.productSkus.includes(p.sku));

  return {
    diagnosisTitle: bestRule.diagnosisTitle,
    severity: bestRule.severity,
    confidence: bestHits > 0 ? bestRule.confidence : 88,
    cropContext: `${crop} • ${acres} acres (${farmerProfile?.state || 'India'})`,
    summary: `${bestRule.summary} Tailored for your ${acres}-acre ${crop} plot.`,
    actionPlan: [
      ...bestRule.actionPlan,
      `Estimated order quantity for ${acres} acres: ${Math.max(1, Math.ceil(acres / 2))} unit(s) — available for 10-minute rapid delivery from your nearest Micro-Hub.`,
    ],
    recommendedProducts,
    suggestedSchemeCodes: bestRule.schemeCodes,
    analyzedAt: new Date().toISOString(),
  };
}

export function matchGovernmentSchemes(farmerProfile, schemes = []) {
  const acres = Number(farmerProfile?.land_acres || 0);
  const income = Number(farmerProfile?.annual_income || 0);
  const irrigation = String(farmerProfile?.irrigation_type || '').toLowerCase();

  return schemes
    .map((s) => {
      const reasons = [];
      const missing = [];
      let score = 60;

      if (acres >= (s.min_acres || 0) && acres <= (s.max_acres || 999)) {
        score += 20;
        reasons.push(`Landholding (${acres} acres) fits ${s.min_acres}–${s.max_acres} acre eligibility window`);
      } else {
        score -= 25;
        missing.push(`Requires landholding between ${s.min_acres} and ${s.max_acres} acres`);
      }

      if (!s.max_annual_income || income <= s.max_annual_income) {
        score += 12;
        reasons.push(`Annual farm income (₹${income.toLocaleString()}) qualifies under scheme threshold`);
      } else {
        score -= 25;
        missing.push(`Annual income must be ≤ ₹${Number(s.max_annual_income).toLocaleString()}`);
      }

      if (s.code === 'PM-KUSUM' && (irrigation.includes('rain') || irrigation.includes('bore'))) {
        score += 8;
        reasons.push(`High priority match for ${farmerProfile.irrigation_type} irrigation upgrade to solar pumping`);
      } else if (s.code === 'PMFBY') {
        score += 8;
        reasons.push(`Active seasonal crop (${farmerProfile?.primary_crop || 'Kharif/Rabi'}) covered against weather & pest loss`);
      } else {
        score += 6;
        reasons.push(`Available across ${farmerProfile?.state || 'all Indian states'} with supervisor-guided filing`);
      }

      const clampedScore = Math.max(25, Math.min(99, score));
      const docs = (() => {
        try { return JSON.parse(s.required_docs_json || '[]'); } catch { return []; }
      })();

      return {
        ...s,
        requiredDocs: docs,
        eligible: missing.length === 0,
        matchScore: clampedScore,
        reasons,
        missingCriteria: missing,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

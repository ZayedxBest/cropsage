// Arabic for the weed service's impact sentences (one per species and stage).
//
// The service sends its impact sentences in English only. Each row keeps the English sentence it
// was translated from: if the service's sentence changes, the old Arabic no longer matches and the
// app shows the new English sentence marked "not translated yet" instead of a stale translation.
//
// The Arabic was drafted on 2026-11-08 in simple farmer-level Arabic, with the species names from
// catalog.ts, and is being reviewed by a native speaker. A row with `ar: null` would show in English,
// marked "not translated yet".
// Copied from the service's app/data/impact_table.csv (1.1.0).

import type { WeedId, WeedStage } from "./catalog";

type Row = { en: string; ar: string | null };

export const WEED_IMPACT: Record<WeedId, Record<WeedStage, Row>> = {
  MorningGlory: {
    Vegetative: { en: "Morning glory vines interfere with crops; seedling removal is preferable before they twine around crop stems and become difficult to control.", ar: "سيقان مجد الصباح تلتف على المحصول وتضايقه. اقلع البادرات وهي صغيرة، قبل أن تلتف على سيقان المحصول ويصعب التخلص منها." },
    Flowering_Seeding: { en: "Where morning glory seed is forming, preventing maturation matters because seeds can remain viable in soil for long periods.", ar: "إذا بدأ مجد الصباح يكوّن البذور، فامنعها من أن تنضج، لأن بذوره تبقى حية في التربة مدة طويلة." },
    Uncertain: { en: "Morning glories are climbing weeds that can become agricultural problems under favorable conditions.", ar: "مجد الصباح عشبة متسلقة، وقد يصبح مشكلة كبيرة في الحقل إذا كانت الظروف مناسبة له." },
  },
  Goosegrass: {
    Vegetative: { en: "Goosegrass competes with crops; removing vegetative plants before flowering limits competition and prevents seed-producing escapes.", ar: "عشب الإوز ينافس المحصول. اقلعه قبل أن يزهر، فتقل منافسته ولا يبقى منه نبات يكوّن البذور." },
    Flowering_Seeding: { en: "Flowering goosegrass escapes should be removed before seed maturation to avoid adding new seed to the soil.", ar: "اقلع نباتات عشب الإوز المزهرة قبل أن تنضج بذورها، حتى لا تضيف بذوراً جديدة إلى التربة." },
    Uncertain: { en: "Goosegrass emerges over an extended season, allowing later plants to compete with crops and replenish the seedbank.", ar: "عشب الإوز ينبت على مدى موسم طويل، فالنباتات المتأخرة تنافس المحصول أيضاً وتزيد البذور في التربة." },
  },
  "Creeping thistle": {
    Vegetative: { en: "Repeated removal of vegetative creeping-thistle shoots depletes storage roots, limiting regrowth and competition with crops.", ar: "اقطع نموات الشوك الزاحف مرة بعد مرة، فهذا يُضعف جذوره التي يخزّن فيها غذاءه، فيقل نموه من جديد وتقل منافسته للمحصول." },
    Flowering_Seeding: { en: "Preventing creeping-thistle seed maturation limits spread to new sites, although established patches also require control of spreading roots.", ar: "امنع بذور الشوك الزاحف من أن تنضج حتى لا ينتشر إلى أماكن جديدة. لكن البقع القديمة تحتاج أيضاً إلى مكافحة جذوره التي تمتد تحت الأرض." },
    Uncertain: { en: "Creeping thistle is a perennial weed that spreads through storage roots as well as seeds.", ar: "الشوك الزاحف عشبة معمّرة تنتشر بجذورها تحت الأرض وبالبذور أيضاً." },
  },
  "Small geranium": {
    Vegetative: { en: "Small geranium can trouble root and vegetable crops; its slow early growth provides an opportunity for control before establishment.", ar: "إبرة الراعي الصغيرة قد تضر محاصيل الجذور والخضار. نموها بطيء في البداية، وهذه فرصة للتخلص منها قبل أن تثبت." },
    Flowering_Seeding: { en: "Even small geranium plants can replenish the soil seedbank, making prevention of further seed set important.", ar: "حتى النباتات الصغيرة من إبرة الراعي الصغيرة تضيف بذوراً إلى التربة، لذلك امنعها من تكوين المزيد من البذور." },
    Uncertain: { en: "Small geranium infests lawns and pastures and can persist through winter.", ar: "إبرة الراعي الصغيرة تنتشر في المسطحات الخضراء والمراعي، ويمكن أن تبقى حية طوال الشتاء." },
  },
  "German chamomile": {
    Vegetative: { en: "Vegetative German chamomile competes with cereals, so controlling it before reproduction limits competition and subsequent seed return.", ar: "البابونج الألماني ينافس محاصيل الحبوب مثل القمح. تخلّص منه قبل أن يزهر، فتقل منافسته ولا يعيد بذوراً إلى التربة." },
    Flowering_Seeding: { en: "Preventing German chamomile seed maturation limits replenishment of a seedbank whose seeds can remain viable for years.", ar: "امنع بذور البابونج الألماني من أن تنضج، لأن بذوره تبقى حية في التربة سنوات." },
    Uncertain: { en: "German chamomile can compete with wheat, with lower weed densities associated with higher wheat yields.", ar: "البابونج الألماني قد ينافس القمح، وكلما قلّ عدده في الحقل زاد محصول القمح." },
  },
  Ragweed: {
    Vegetative: { en: "Ragweed seedlings grow rapidly and compete with crops; early control is preferable before stem elongation and stronger root establishment.", ar: "بادرات عشبة الرجيد تنمو بسرعة وتنافس المحصول. الأفضل مكافحتها مبكراً، قبل أن تطول سيقانها وتقوى جذورها." },
    Flowering_Seeding: { en: "Ragweed seed can persist in soil; preventing new seed set avoids replenishing a seedbank that can sustain future infestations.", ar: "بذور عشبة الرجيد تبقى في التربة. امنعها من تكوين بذور جديدة حتى لا تزيد البذور التي تعيد الإصابة في المواسم القادمة." },
    Uncertain: { en: "Ragweed can re-root in moist soil, allowing incompletely removed plants to sustain infestations.", ar: "عشبة الرجيد قد تعود وتضرب جذورها في التربة الرطبة، فالنباتات التي لم تُقلع كاملة قد تبقى وتستمر الإصابة." },
  },
  "Thorn apple": {
    Vegetative: { en: "Thorn apple grows upward rapidly, so early removal of seedlings limits crop competition before plants overtop the crop.", ar: "الداتورة تطول بسرعة، فاقلع بادراتها مبكراً قبل أن تعلو فوق المحصول وتنافسه." },
    Flowering_Seeding: { en: "Thorn apple retains seeds on standing plants; preventing their maturation and return to soil reduces future infestation.", ar: "الداتورة تحتفظ ببذورها على النبات وهو قائم. امنع البذور من أن تنضج وتسقط في التربة، فتقل الإصابة في المستقبل." },
    Uncertain: { en: "Thorn apple responds strongly to nutrient supply, so excessive fertilization can favor this crop weed.", ar: "الداتورة تستفيد كثيراً من السماد، فالتسميد الزائد قد يساعدها على النمو في الحقل." },
  },
  Waterhemp: {
    Vegetative: { en: "Waterhemp competes with crops, but tiny seedlings are vulnerable to mechanical weeding, making early control valuable.", ar: "القطيفة المائية تنافس المحصول، لكن بادراتها الصغيرة يسهل التخلص منها بالعزق، لذلك المكافحة المبكرة مفيدة." },
    Flowering_Seeding: { en: "Flowering waterhemp should be removed from the field to prevent cut plants from producing seed and replenishing the seedbank.", ar: "أخرج نباتات القطيفة المائية المزهرة من الحقل، لأن النباتات المقطوعة قد تكوّن بذوراً وتزيد البذور في التربة." },
    Uncertain: { en: "Waterhemp can recover rapidly after clipping, so cutting alone may leave plants able to continue the infestation.", ar: "القطيفة المائية تعود للنمو بسرعة بعد قصّها، فالقص وحده قد يترك النبات قادراً على مواصلة الإصابة." },
  },
  SpottedSpurge: {
    Vegetative: { en: "Spotted spurge can reduce crop growth; early cultivation targets seedlings before established mats become difficult to control.", ar: "اللبين المبقّع قد يضعف نمو المحصول. اعزق مبكراً لتتخلص من البادرات قبل أن تفرش على الأرض ويصعب التخلص منها." },
    Flowering_Seeding: { en: "Prevent further spotted-spurge seed set promptly, because prolific seed production sustains new infestations.", ar: "امنع اللبين المبقّع من تكوين المزيد من البذور بسرعة، لأنه يعطي بذوراً كثيرة جداً تسبب إصابات جديدة." },
    Uncertain: { en: "Spotted spurge can host fungal diseases of cultivated crops in addition to suppressing desirable plant growth.", ar: "اللبين المبقّع قد يحمل أمراضاً فطرية تصيب المحاصيل، إضافة إلى أنه يضعف نمو النباتات المفيدة." },
  },
  Carpetweed: {
    Vegetative: { en: "Carpetweed competes poorly under taller vegetation; early pulling or hoeing prevents spreading mats from occupying open cultivated ground.", ar: "المولوجو لا ينافس جيداً تحت النباتات الطويلة. اقلعه أو اعزقه مبكراً حتى لا يفرش على الأرض المحروثة المكشوفة." },
    Flowering_Seeding: { en: "Carpetweed spreads through reseeding, so removal before seed maturation prevents further spread of unwanted seed.", ar: "المولوجو ينتشر ببذوره، فاقلعه قبل أن تنضج البذور حتى لا ينتشر أكثر." },
    Uncertain: { en: "Carpetweed forms spreading mats on disturbed cultivated ground but competes poorly under taller vegetation.", ar: "المولوجو يفرش على الأرض المحروثة، لكنه لا ينافس جيداً تحت النباتات الطويلة." },
  },
  "White goosefoot": {
    Vegetative: { en: "White goosefoot competes with crops; cultivation can bury tiny seedlings while preserving the crop’s initial competitive advantage.", ar: "السرمق الأبيض ينافس المحصول. العزق يدفن بادراته الصغيرة، ويبقى المحصول متقدماً عليه في بداية نموه." },
    Flowering_Seeding: { en: "Flowered white goosefoot can continue producing seeds after mowing, so remove flowering plants to limit further seedbank replenishment.", ar: "السرمق الأبيض المزهر قد يستمر في تكوين البذور بعد الحش، لذلك اقلع النباتات المزهرة حتى لا تزيد البذور في التربة." },
    Uncertain: { en: "White goosefoot produces abundant, long-lived seed, making prevention of repeated seed return important for long-term management.", ar: "السرمق الأبيض يعطي بذوراً كثيرة تعيش طويلاً، لذلك من المهم منع بذوره من العودة إلى التربة مرة بعد مرة." },
  },
  "Hybrid goosefoot": {
    Vegetative: { en: "Hybrid goosefoot occurs among weeds competing early with maize for nutrients, making early removal important.", ar: "السرمق الهجين من الأعشاب التي تنافس الذرة على الغذاء في بداية نموها، لذلك من المهم قلعه مبكراً." },
    Flowering_Seeding: { en: "Preventing hybrid goosefoot seed set limits replenishment of a persistent soil seedbank.", ar: "امنع السرمق الهجين من تكوين البذور، حتى لا تزيد بذوره التي تبقى في التربة طويلاً." },
    Uncertain: { en: "Hybrid goosefoot produces dormant seeds that can persist in soil and support later infestations.", ar: "بذور السرمق الهجين قد تبقى ساكنة في التربة مدة طويلة، ثم تنبت وتسبب إصابات لاحقة." },
  },
  "Cockspur grass": {
    Vegetative: { en: "Cockspur grass grows rapidly in summer crops, so timely cultivation of seedlings limits competition before plants become established.", ar: "الدنيبة تنمو بسرعة في المحاصيل الصيفية، فاعزق بادراتها في الوقت المناسب قبل أن تثبت وتنافس المحصول." },
    Flowering_Seeding: { en: "Removing reproductive cockspur-grass escapes before seed maturation limits new seed input and supports long-term control.", ar: "اقلع نباتات الدنيبة التي أزهرت قبل أن تنضج بذورها، فهذا يقلل البذور الجديدة ويساعد على مكافحتها على المدى الطويل." },
    Uncertain: { en: "Cockspur grass can root where tillers contact soil, allowing surviving plants to remain troublesome after incomplete control.", ar: "الدنيبة قد تضرب جذوراً حيث تلمس فروعها التربة، فالنباتات التي لم تُقلع كاملة تبقى مزعجة." },
  },
  "Red-root amaranth": {
    Vegetative: { en: "Red-root amaranth competes with crops; cultivate at emergence, when tiny seedlings can be buried before larger plants become established.", ar: "القطيفة حمراء الجذر تنافس المحصول. اعزق عند ظهور البادرات، فهي صغيرة ويسهل دفنها قبل أن تكبر وتثبت." },
    Flowering_Seeding: { en: "Flowered red-root amaranth can form seeds after mowing or light tillage, so remove reproductive plants to prevent additional seed return.", ar: "القطيفة حمراء الجذر المزهرة قد تكوّن البذور حتى بعد الحش أو الحراثة الخفيفة، فاقلع النباتات المزهرة حتى لا تضيف بذوراً جديدة." },
    Uncertain: { en: "Red-root amaranth responds strongly to nitrogen and phosphorus, so excessive fertility can favor its growth.", ar: "القطيفة حمراء الجذر تستفيد كثيراً من النيتروجين والفوسفور، فالتسميد الزائد قد يساعدها على النمو." },
  },
  "Benghal Dayflower": {
    Vegetative: { en: "Benghal dayflower threatens cotton production; starting control at planting limits establishment before creeping stems root and spread.", ar: "الكوميلينا البنغالية خطر على القطن. ابدأ مكافحتها من وقت الزراعة، قبل أن تمد سيقانها الزاحفة جذوراً وتنتشر." },
    Flowering_Seeding: { en: "Benghal dayflower produces seeds both above and below ground, so preventing further seed production is urgent.", ar: "الكوميلينا البنغالية تكوّن بذوراً فوق الأرض وتحتها، لذلك منعها من تكوين المزيد من البذور أمر عاجل." },
    Uncertain: { en: "Benghal dayflower can re-establish from stem fragments left after cultivation.", ar: "الكوميلينا البنغالية قد تنمو من جديد من قطع السيقان التي تبقى بعد العزق." },
  },
  Burclover: {
    Vegetative: { en: "Unwanted burclover can hinder clover establishment; removing vegetative plants prevents them from supplying hard seed for later reinfestation.", ar: "النفل الشوكي قد يعيق نمو البرسيم المزروع. اقلعه قبل أن يزهر حتى لا يعطي بذوراً صلبة تعيد الإصابة لاحقاً." },
    Flowering_Seeding: { en: "Preventing burclover seed maturation limits dispersal in hooked burrs and the supply of seed that can remain viable for years.", ar: "امنع بذور النفل الشوكي من أن تنضج، فهي تنتشر داخل ثمار شوكية تعلق بما يلمسها، وتبقى حية في التربة سنوات." },
    Uncertain: { en: "Burclover can host the cherry X-disease pathogen and its leafhopper vector, increasing disease-management concerns in cherry orchards.", ar: "النفل الشوكي قد يحمل مسبب مرض إكس في الكرز والحشرة التي تنقله (نطاط الأوراق)، فيزيد الخطر في بساتين الكرز." },
  },
  Rice_Sedge: {
    Vegetative: { en: "Rice sedge can infest major crops; removing vegetative plants before flowering prevents seed production and renewed infestation.", ar: "سعد الأرز قد يصيب محاصيل مهمة. اقلعه قبل أن يزهر حتى لا يكوّن بذوراً وتعود الإصابة." },
    Flowering_Seeding: { en: "Rice sedge can produce another generation within the same season, making prevention of further seed set urgent.", ar: "سعد الأرز قد يعطي جيلاً جديداً في الموسم نفسه، لذلك منعه من تكوين المزيد من البذور أمر عاجل." },
    Uncertain: { en: "Rice sedge is a major weed of rice, cotton and soybean in warm, wet environments.", ar: "سعد الأرز من أهم أعشاب الأرز والقطن وفول الصويا في المناطق الحارة الرطبة." },
  },
  Common_Mallow: {
    Vegetative: { en: "Weedy mallows can reduce crop yields; removing young plants is easier before their taproots become woody and difficult to extract.", ar: "الخبيزة قد تقلل المحصول. اقلع النباتات الصغيرة، فهذا أسهل قبل أن يتخشب جذرها الوتدي ويصعب نزعه." },
    Flowering_Seeding: { en: "Preventing mallow seed set reduces future infestations because hard-coated seeds can remain viable in soil.", ar: "امنع الخبيزة من تكوين البذور، لأن بذورها قشرتها صلبة وتبقى حية في التربة، فتقل الإصابة في المستقبل." },
    Uncertain: { en: "Large mallow plants can interfere with crop harvesting machinery, while dense infestations can lower yields.", ar: "نباتات الخبيزة الكبيرة قد تعيق آلات الحصاد، وكثرتها في الحقل قد تقلل المحصول." },
  },
  Congress_Grass: {
    Vegetative: { en: "Congress grass competes with young crops; early intervention is important before rapid flowering and seed production allow spread.", ar: "البارثينيوم ينافس المحصول وهو صغير. تدخّل مبكراً، لأنه يزهر بسرعة ويكوّن البذور وينتشر." },
    Flowering_Seeding: { en: "Congress grass can produce seed repeatedly, and buried seed can persist; preventing further seed set limits continuing spread.", ar: "البارثينيوم قد يكوّن البذور مرة بعد مرة، وبذوره المدفونة تبقى في التربة. امنعه من تكوين المزيد من البذور حتى لا يستمر انتشاره." },
    Uncertain: { en: "Congress grass can reduce crop yields and contaminate harvested grain.", ar: "البارثينيوم قد يقلل المحصول، وتختلط بذوره بالحبوب عند الحصاد." },
  },
  Horse_Purslane: {
    Vegetative: { en: "Horse purslane competes with crops; early growth offers an effective control window before reproduction adds persistent seed.", ar: "رجلة الخيل تنافس المحصول. بداية نموها هي أفضل وقت لمكافحتها، قبل أن تكوّن بذوراً تبقى في التربة." },
    Flowering_Seeding: { en: "Horse-purslane seeds can remain viable in soil for years, so preventing further seed maturation limits future infestations.", ar: "بذور رجلة الخيل تبقى حية في التربة سنوات، لذلك امنعها من أن تنضج حتى تقل الإصابة في المستقبل." },
    Uncertain: { en: "Horse purslane is a troublesome summer weed that competes with a range of agricultural crops.", ar: "رجلة الخيل عشبة صيفية مزعجة تنافس محاصيل زراعية كثيرة." },
  },
};

/** The sentence in the farmer's language, or the English one marked as not translated yet. */
export function impactText(species: WeedId, stage: WeedStage, en: string, lang: "en" | "ar"): { text: string; translated: boolean } {
  if (lang === "en") return { text: en, translated: true };
  const row = WEED_IMPACT[species]?.[stage];
  return row?.ar && row.en === en ? { text: row.ar, translated: true } : { text: en, translated: false };
}

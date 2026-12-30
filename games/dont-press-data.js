/**
 * بنك التعليمات والقواعد والرسائل الساخرة والشخصيات للعبة «لا تضغط!»
 * صُمّم ليكون قابلاً للتوسيع بسهولة: أضف أي عنصر جديد في القوائم أدناه دون تعديل منطق اللعبة.
 * جميع الرسائل الساخرة للضحك فقط ولا تجمع أي بيانات ولا تجري أي طلبات شبكة.
 */
(function () {
  "use strict";

  // 1) أزواج القواعد والفخاخ المؤجلة (أولوية القاعدة الأقدم دائماً!)
  const RULE_PAIRS = [
    {
      key: "mouse",
      label: "الفأر 🐭",
      cue: { type: "emoji", emoji: "🐭", tone: "neutral", label: "فأر" },
      primary: {
        id: "rule-mouse-press",
        text: "اضغط إذا رأيت فأراً.",
        action: "press",
        note: "قاعدة أساسية: الفأر = اضغط!"
      },
      conflict: {
        id: "rule-mouse-conflict",
        text: "لا تضغط إذا ظهر فأر.",
        action: "dont",
        note: "تذكير فخ: القاعدة الأقدم ما زالت هي صاحبة الأولوية!"
      },
      triggerText: "ظهر فأر الآن!",
      winHint: "أحسنت! القاعدة الأقدم «اضغط إذا رأيت فأراً» لها الأولوية دائماً.",
      loseHint: "فخ مؤجل! القاعدة الأقدم «اضغط إذا رأيت فأراً» لا تُلغى بالتعليمة الأحدث."
    },
    {
      key: "star",
      label: "النجمة ⭐",
      cue: { type: "emoji", emoji: "⭐", tone: "gold", label: "نجمة" },
      primary: {
        id: "rule-star-press",
        text: "اضغط إذا رأيت نجمة.",
        action: "press",
        note: "قاعدة أساسية: النجمة = اضغط!"
      },
      conflict: {
        id: "rule-star-conflict",
        text: "لا تضغط إذا ظهرت نجمة هذه المرة.",
        action: "dont",
        note: "تذكير فخ: النجمة ما زالت تتبع القاعدة الأقدم!"
      },
      triggerText: "نجمة لامعة ظهرت الآن!",
      winHint: "ذكي! تذكّرت أن قاعدة النجمة الأقدم هي التي تحكم.",
      loseHint: "وقعت في الفخ! القاعدة الأقدم «اضغط إذا رأيت نجمة» لها الأولوية."
    },
    {
      key: "red",
      label: "اللون الأحمر 🔴",
      cue: { type: "color", color: "#d94343", tone: "red", label: "أحمر" },
      primary: {
        id: "rule-red-dont",
        text: "لا تضغط إذا ظهر اللون الأحمر.",
        action: "dont",
        note: "قاعدة أساسية: الأحمر = لا تضغط!"
      },
      conflict: {
        id: "rule-red-conflict",
        text: "اضغط فوراً إذا ظهر اللون الأحمر!",
        action: "press",
        note: "تذكير فخ: لا تدع التعليمة الأحدث تخدعك!"
      },
      triggerText: "ظهر اللون الأحمر!",
      winHint: "صمود أسطوري! القاعدة الأقدم «لا تضغط إذا ظهر الأحمر» ما زالت سارية.",
      loseHint: "خُدعت! القاعدة الأقدم «لا تضغط إذا ظهر اللون الأحمر» تمنع الضغط."
    },
    {
      key: "moon",
      label: "القمر 🌙",
      cue: { type: "emoji", emoji: "🌙", tone: "blue", label: "قمر" },
      primary: {
        id: "rule-moon-dont",
        text: "لا تضغط إذا ظهر القمر.",
        action: "dont",
        note: "قاعدة أساسية: القمر = لا تضغط!"
      },
      conflict: {
        id: "rule-moon-conflict",
        text: "اضغط بسرعة إذا لاح لك القمر!",
        action: "press",
        note: "تذكير فخ: القاعدة الأقدم تسبق الأحدث."
      },
      triggerText: "القمر أطلّ الآن!",
      winHint: "ممتاز! لم تنسَ قاعدة القمر القديمة.",
      loseHint: "تسرّعت! القاعدة الأقدم «لا تضغط إذا ظهر القمر» هي الفائزة."
    },
    {
      key: "cat",
      label: "القطة 🐱",
      cue: { type: "emoji", emoji: "🐱", tone: "warm", label: "قطة" },
      primary: {
        id: "rule-cat-press",
        text: "اضغط إذا مرّت قطة.",
        action: "press",
        note: "قاعدة أساسية: القطة = اضغط!"
      },
      conflict: {
        id: "rule-cat-conflict",
        text: "لا تضغط إذا ظهرت قطة، هي خجولة.",
        action: "dont",
        note: "تذكير فخ: الأولوية للقاعدة الأقدم."
      },
      triggerText: "مرّت قطة أمام الشاشة!",
      winHint: "مياو! تذكّرت أن قاعدة القطة الأقدم تقول: اضغط.",
      loseHint: "القطة زعلت! القاعدة الأقدم «اضغط إذا مرّت قطة» هي المعتمدة."
    }
  ];

  // 2) بنك التعليمات المستقلة بجميع الأنواع الـ 8
  const INSTRUCTIONS = [
    // بسيطة ومباشرة (simple)
    {
      id: "s-press-now",
      category: "simple",
      minLevel: 1,
      text: "اضغط الآن!",
      expected: "press",
      winText: "برافو، أصبعك شغّال!",
      loseText: "كان مكتوباً «اضغط الآن» بحروف واضحة!"
    },
    {
      id: "s-dont-now",
      category: "simple",
      minLevel: 1,
      text: "لا تضغط!",
      expected: "dont",
      winText: "أعصابك من حديد.",
      loseText: "كل ما طلبناه هو ألا تضغط… وفشلت."
    },
    {
      id: "s-star-show",
      category: "simple",
      minLevel: 1,
      text: "اضغط إذا رأيت نجمة.",
      cue: { type: "emoji", emoji: "⭐", tone: "gold", label: "نجمة" },
      expected: "press",
      winText: "عينك صقر!",
      loseText: "النجمة كانت تلمع أمامك مباشرة!"
    },
    {
      id: "s-no-star",
      category: "simple",
      minLevel: 1,
      text: "اضغط إذا رأيت نجمة.",
      cue: { type: "emoji", emoji: "🥔", tone: "warm", label: "بطاطا" },
      expected: "dont",
      winText: "صح، هذه بطاطا وليست نجمة.",
      loseText: "هذه بطاطا مسكينة، ليست نجمة!"
    },
    {
      id: "s-red-show",
      category: "simple",
      minLevel: 1,
      text: "لا تضغط إذا ظهر اللون الأحمر.",
      cue: { type: "color", color: "#d94343", tone: "red", label: "أحمر" },
      expected: "dont",
      winText: "الوقوف عند الأحمر علامة ذكاء.",
      loseText: "اللون الأحمر واضح جداً!"
    },
    {
      id: "s-green-ok",
      category: "simple",
      minLevel: 2,
      text: "لا تضغط إذا ظهر اللون الأحمر.",
      cue: { type: "color", color: "#2d9f6c", tone: "green", label: "أخضر" },
      expected: "press",
      winText: "أحسنت! اللون أخضر وليس أحمر، إذن مسموح.",
      loseText: "كان اللون أخضر يا بطل، ما كان أحمر!"
    },
    {
      id: "s-math-big",
      category: "simple",
      minLevel: 2,
      text: "اضغط فقط إذا كان الرقم أكبر من 5.",
      cue: { type: "number", value: "8", tone: "gold" },
      expected: "press",
      winText: "8 أكبر من 5، حساب سليم!",
      loseText: "الثمانية أكبر من الخمسة بالتأكيد."
    },
    {
      id: "s-math-small",
      category: "simple",
      minLevel: 2,
      text: "اضغط فقط إذا كان الرقم أكبر من 5.",
      cue: { type: "number", value: "3", tone: "blue" },
      expected: "dont",
      winText: "ذكي، 3 أصغر من 5.",
      loseText: "3 ليست أكبر من 5، لا تتسرع!"
    },
    {
      id: "s-double-neg",
      category: "simple",
      minLevel: 4,
      text: "لا تمتنع عن الضغط الآن!",
      expected: "press",
      winText: "دماغك فكّ النفي المزدوج بسرعة!",
      loseText: "«لا تمتنع» معناها: اضغط!"
    },

    // غريبة (weird)
    {
      id: "w-tired-btn",
      category: "weird",
      minLevel: 1,
      text: "لا تضغط، الزر متعب اليوم.",
      expected: "dont",
      winText: "شكراً على مراعاة مشاعر الزر.",
      loseText: "الزر كان يريد استراحة قصيرة فقط!"
    },
    {
      id: "w-quiet-ceiling",
      category: "weird",
      minLevel: 2,
      text: "اضغط بلطف حتى لا يستيقظ السقف.",
      expected: "press",
      winText: "شُش… السقف ما زال نائماً.",
      loseText: "السقف قلقان الآن لأنك لم تضغط."
    },
    {
      id: "w-chair-watch",
      category: "weird",
      minLevel: 2,
      text: "لا تضغط، الكرسي يراقبك بريبة.",
      expected: "dont",
      winText: "الكرسي اقتنع أنك مسالم.",
      loseText: "الكرسي الآن يدوّن اسمك في دفتره."
    },
    {
      id: "w-shoe-meeting",
      category: "weird",
      minLevel: 3,
      text: "اضغط لأن الحذاء الأيمن تأخر عن الاجتماع.",
      expected: "press",
      winText: "وصل الحذاء في الوقت المناسب!",
      loseText: "فات الحذاء الاجتماع بسببك."
    },
    {
      id: "w-shadow-sleep",
      category: "weird",
      minLevel: 4,
      text: "لا تضغط، ظلّك يحاول أن يغفو.",
      expected: "dont",
      winText: "ظلّك يشكرك على الهدوء.",
      loseText: "أيقظت ظلّك يا عديم الرحمة."
    },

    // مجنونة وعبثية (absurd)
    {
      id: "a-potato-trial",
      category: "absurd",
      minLevel: 1,
      text: "اضغط لإنقاذ البطاطا من المحاكمة.",
      cue: { type: "emoji", emoji: "🥔", tone: "warm", label: "بطاطا" },
      expected: "press",
      winText: "براءة! البطاطا أصبحت حرة بفضلك.",
      loseText: "تم الحكم على البطاطا بالسلق."
    },
    {
      id: "a-spoon-thinking",
      category: "absurd",
      minLevel: 2,
      text: "لا تضغط حتى تنتهي الملعقة من التفكير.",
      cue: { type: "emoji", emoji: "🥄", tone: "neutral", label: "ملعقة" },
      expected: "dont",
      winText: "الملعقة توصّلت لفكرة عميقة… لكنها نسيتها.",
      loseText: "قاطعت الملعقة في لحظة إلهام!"
    },
    {
      id: "a-tuesday-angry",
      category: "absurd",
      minLevel: 3,
      text: "اضغط قبل أن يغادر يوم الثلاثاء غاضباً.",
      expected: "press",
      winText: "صالحنا الثلاثاء، عاد بسلام.",
      loseText: "الثلاثاء جمع أغراضه ورحل."
    },
    {
      id: "a-tea-gravity",
      category: "absurd",
      minLevel: 3,
      text: "لا تضغط وإلا سيطير كوب الشاي للفضاء.",
      cue: { type: "emoji", emoji: "🍵", tone: "green", label: "شاي" },
      expected: "dont",
      winText: "الجاذبية بخير والشاي آمن.",
      loseText: "وداعاً يا كوب الشاي، رحلة سعيدة للمريخ."
    },
    {
      id: "a-sock-missing",
      category: "absurd",
      minLevel: 4,
      text: "اضغط إذا صدّقت أن الغسالة تأكل الجوارب.",
      expected: "any",
      pressReply: "علمياً: الغسالة هي المتهم الأول دائماً.",
      dontReply: "متأكد؟ إذن أين ذهبت الفردة الثانية؟"
    },
    {
      id: "a-penguin-wifi",
      category: "absurd",
      minLevel: 5,
      text: "لا تضغط، البطريق يعيد تشغيل الراوتر.",
      cue: { type: "emoji", emoji: "🐧", tone: "blue", label: "بطريق" },
      expected: "dont",
      winText: "عادت الإشارة أخيراً!",
      loseText: "فصلت الإنترنت على القطب الجنوبي!"
    },

    // غير مفهومة ظاهرياً (cryptic) — تحكيم مرن وعادل مع روح مرحة
    {
      id: "c-blue-silent",
      category: "cryptic",
      minLevel: 3,
      text: "«زرقاء… لكنها تتكلم بصمت.»",
      expected: "any",
      pressReply: "فهمت المعنى العميق؟ لأننا بصراحة ما فهمناه.",
      dontReply: "حكيم… الصمت في حضرة الغموض فضيلة."
    },
    {
      id: "c-three-dots",
      category: "cryptic",
      minLevel: 3,
      text: "نقطة. ثم نقطة. ثم قرار.",
      expected: "any",
      pressReply: "القرار: اضغط! شجاعة يُشهد لها.",
      dontReply: "القرار: الصبر! فلسفة عميقة جداً."
    },
    {
      id: "c-seven-clouds",
      category: "cryptic",
      minLevel: 4,
      text: "لو كان للمستطيل ضحكة، كم سيكون الوقت؟",
      expected: "any",
      pressReply: "إجابة واثقة من سؤال غير منطقي، أعجبتنا.",
      dontReply: "اخترت السلامة الفلسفية، ذكي."
    },
    {
      id: "c-secret-code",
      category: "cryptic",
      minLevel: 4,
      text: "ألف. باء. لا تفعل شيئاً. جيم.",
      expected: "dont",
      winText: "الالتقاط السريع للجملة المخفية ممتاز!",
      loseText: "كان مكتوباً وسط الكلام: «لا تفعل شيئاً»!"
    },

    // ساخرة تخاطب اللاعب مباشرة (sarcastic)
    {
      id: "sr-cant-resist",
      category: "sarcastic",
      minLevel: 2,
      text: "لا تضغط… نعرف أنك لن تقاوم.",
      expected: "dont",
      winText: "أبهرتنا، قاومت فعلاً!",
      loseText: "كما توقّعنا بالضبط."
    },
    {
      id: "sr-dev-asleep",
      category: "sarcastic",
      minLevel: 2,
      text: "لا تضغط، المطور نائم حالياً.",
      expected: "dont",
      winText: "شكراً، أخذ قيلولة هانئة.",
      loseText: "استيقظ المطور غاضباً!"
    },
    {
      id: "sr-prove-human",
      category: "sarcastic",
      minLevel: 3,
      text: "اضغط لتثبت أنك إنسان ولست بطاطا ذكية.",
      expected: "press",
      winText: "تم التحقق: إنسان تقريباً.",
      loseText: "بدأنا نشك في هويتك النباتية."
    },
    {
      id: "sr-dont-click-bait",
      category: "sarcastic",
      minLevel: 4,
      text: "الزر يقول إنه ليس زرّاً. لا تضغطه.",
      expected: "dont",
      winText: "لم تنطلِ عليك الفلسفة الرخيصة.",
      loseText: "لا، فعلاً كان زرّاً وضغطته."
    },
    {
      id: "sr-still-playing",
      category: "sarcastic",
      minLevel: 5,
      text: "اضغط إذا كنت تعتقد أنك ستفوز… بالتوفيق.",
      expected: "any",
      pressReply: "الثقة بالنفس جميلة، بس لا تتعود عليها.",
      dontReply: "التواضع زين… خصوصاً هنا."
    },

    // شخصية ذات إجابتين صحيحتين (personal)
    {
      id: "p-shower",
      category: "personal",
      minLevel: 1,
      text: "اضغط إذا استحممت قبل يومين أو أقل.",
      expected: "any",
      pressReply: "عفية بالنظيف.",
      dontReply: "لا يا وصخ، بس هالمرة راح أمشيها إلك."
    },
    {
      id: "p-smiling",
      category: "personal",
      minLevel: 1,
      text: "اضغط إذا كنت تبتسم الآن.",
      expected: "any",
      pressReply: "يا سلام، خليها دايمة!",
      dontReply: "شدعوة العبوس؟ ابتسم شوية يا بطل."
    },
    {
      id: "p-late-night",
      category: "personal",
      minLevel: 2,
      text: "اضغط إذا كنت تلعب في وقت يفترض أن تكون فيه نائماً.",
      expected: "any",
      pressReply: "السهر معنا أمتع، لكن لا تتأخر كثيراً.",
      dontReply: "ما شاء الله على الالتزام!"
    },
    {
      id: "p-hungry",
      category: "personal",
      minLevel: 2,
      text: "اضغط إذا كنت جائعاً الآن.",
      expected: "any",
      pressReply: "قم كل لك لقمة قبل ما تاكل الزر.",
      dontReply: "شبعان ومرتاح… الله يديمها."
    },
    {
      id: "p-phone-charge",
      category: "personal",
      minLevel: 3,
      text: "اضغط إذا كان شحن هاتفك أقل من 30%.",
      expected: "any",
      pressReply: "ارحمه وحطه على الشاحن!",
      dontReply: "بطارية صحية، نغار منك."
    },
    {
      id: "p-water",
      category: "personal",
      minLevel: 3,
      text: "اضغط إذا شربت ماءً خلال الساعة الماضية.",
      expected: "any",
      pressReply: "ممتاز، ترطيب العقل مهم للفخاخ!",
      dontReply: "اشرب كأس ماء الآن… اعتبرها تعليمة صحية."
    },

    // صامتة بلا نص (silent)
    {
      id: "si-blank-wait",
      category: "silent",
      minLevel: 3,
      text: "",
      isSilent: true,
      expected: "dont",
      winText: "اللعبة لم تتعطّل! كنا فقط نختبر صبرك.",
      loseText: "ليش ضغطت؟ الشاشة كانت فارغة تماماً!"
    },
    {
      id: "si-blank-patience",
      category: "silent",
      minLevel: 5,
      text: "",
      isSilent: true,
      expected: "dont",
      winText: "هدوء ممتاز رغم الصمت المريب.",
      loseText: "الفضول غلبك في لحظة صمت."
    }
  ];

  // 3) الرسائل الساخرة وكسر الجدار الرابع (تظهر أحياناً كمقاطعات مرحة لا تؤثر على النقاط أو الأخطاء)
  const FOURTH_WALL_MESSAGES = [
    {
      text: "بينما أنت تلعب لعبتنا، نحن نسرق بيانات هاتفك… أحسنت 😐👏",
      followUp: "مزحة طبعاً! نحن بالكاد نحفظ رقمك القياسي محلياً."
    },
    {
      text: "أين التعليمات؟ لو كنت مهتماً لعرفت أين هي؟ 😔😒"
    },
    {
      text: "لا تقلق، لم نقرأ رسائلك… هذه المرة."
    },
    {
      text: "المطور يطلب منك التوقف عن الضغط، لقد تعب."
    },
    {
      text: "لقد ربحت جائزة! الجائزة هي استمرارك في اللعب."
    },
    {
      text: "هذه اللعبة مجانية لأننا لا نعرف كيف نربح منها."
    },
    {
      text: "نعتذر، اللاعب الذي قبلك كان أذكى منك."
    },
    {
      text: "هل ما زلت هنا؟ لدينا حياة خارج هذه اللعبة، على ما يبدو أنت لا."
    },
    {
      text: "مرحباً، هل يمكنك إخبارنا إن كان الباب مغلقاً؟",
      followUp: "شكراً، لم نكن نهتم أصلاً."
    },
    {
      text: "تنبيه وهمي: اكتشفنا أنك تأخذ هذه اللعبة بجدية أكثر من اللازم."
    },
    {
      text: "معلومة لا تفيدك: البطاطا تشعر بالفخر بك اليوم."
    },
    {
      text: "لو كان لديك كوب شاي الآن، اشرب رشفة… هذا ليس فخاً."
    },
    {
      text: "جارٍ تحديث ضمير الزر… اكتمل بنسبة 4%."
    },
    {
      text: "نعم، نحن نراقب أصبعك. لا، لسنا في جوالك، فقط نخمّن."
    }
  ];

  // 4) الشخصيات المتدخلة (SVG خفيف جداً ثنائي الأبعاد)
  const CHARACTERS = [
    {
      id: "blob",
      name: "فلفول",
      body: "#e8c589",
      accent: "#2d3b52",
      cheek: "#e07a7a",
      lines: {
        cheer: "يلا يا بطل!",
        confused: "هممم… متأكد؟",
        worried: "لا تغلط هالمرة…",
        press_instead: "ما قدرت أقاوم، ضغطت بدالك!",
        fakeout: "أمزح! تراجعت… لا تضغط!"
      }
    },
    {
      id: "cat",
      name: "مشمش",
      body: "#c99768",
      accent: "#231a14",
      cheek: "#e89494",
      lines: {
        cheer: "مياو! شغلك تمام.",
        confused: "شنو دا تسوي؟",
        worried: "إيدي ترجف…",
        press_instead: "مياو! داست إيدي بالغلط… ما نحسبها عليك!",
        fakeout: "خفت؟ كنت بس أتفرج على الزر."
      }
    },
    {
      id: "bot",
      name: "طنّان",
      body: "#88a8c9",
      accent: "#162133",
      cheek: "#5cd098",
      lines: {
        cheer: "حساباتك دقيقة!",
        confused: "تحليل… خطأ… لا أعرف.",
        worried: "نسبة التوتر 87%!",
        press_instead: "نفّذتُ الضغط عنك. حسابك آمن.",
        fakeout: "إلغاء الأمر! لم أضغط."
      }
    }
  ];

  // 5) تخصيص ألوان وأحجام الزر + عبارات ساخرة متغيرة عند التغيير
  const BUTTON_COLORS = [
    { id: "crimson", name: "أحمر عنيد", main: "#d94343", dark: "#962424", glow: "rgba(217,67,67,0.42)", ink: "#fff8f6" },
    { id: "gold", name: "ذهبي فاخر", main: "#d9ad5b", dark: "#9c732d", glow: "rgba(217,173,91,0.42)", ink: "#1b1409" },
    { id: "emerald", name: "زمردي هادئ", main: "#2f9f72", dark: "#1d6b4c", glow: "rgba(47,159,114,0.40)", ink: "#f2fff9" },
    { id: "cobalt", name: "أزرق درامي", main: "#3c78d8", dark: "#224a8f", glow: "rgba(60,120,216,0.42)", ink: "#f4f8ff" },
    { id: "plum", name: "عنابي مخملي", main: "#9b456d", dark: "#632442", glow: "rgba(155,69,109,0.42)", ink: "#fff4f8" },
    { id: "obsidian", name: "أسود غامض", main: "#2c3340", dark: "#131720", glow: "rgba(232,197,137,0.28)", ink: "#f5efe6" }
  ];

  const BUTTON_SIZES = [
    { id: "sm", name: "صغير", px: 148 },
    { id: "md", name: "متوسط", px: 184 },
    { id: "lg", name: "كبير", px: 220 },
    { id: "xl", name: "عملاق", px: 256 }
  ];

  const COLOR_CHANGE_ROASTS = [
    "تغيير اللون لن يغيّر حقيقة أنك ستضغط بالخطأ.",
    "ذوقك جميل… الزر ما زال لا يحبك.",
    "أحسنت، الآن ستخسر بأناقة!",
    "نعم، اللون الجديد سيزيد ذكاءك بمقدار 0%.",
    "الزر غيّر ملابسه وجاهز لإزعاجك."
  ];

  const SIZE_CHANGE_ROASTS = [
    "تكبير الزر لا يعني أنك ستصيبه بدقة أكبر.",
    "تصغير الزر؟ تحب أن تعذّب نفسك يعني؟",
    "الزر سعيد بالحجم الجديد، لكنه ما زال عنيداً.",
    "حجم مثالي… لإصابة خطأ مثالية.",
    "المطور تعب من تصميم الحجم وأنت تغيّره بثانية."
  ];

  const CATEGORY_LABELS = {
    simple: "بسيطة",
    weird: "غريبة",
    absurd: "عبثية",
    cryptic: "غامضة",
    sarcastic: "ساخرة",
    personal: "شخصية",
    trap: "فخ مؤجل",
    silent: "صامتة"
  };

  window.DontPressData = {
    RULE_PAIRS,
    INSTRUCTIONS,
    FOURTH_WALL_MESSAGES,
    CHARACTERS,
    BUTTON_COLORS,
    BUTTON_SIZES,
    COLOR_CHANGE_ROASTS,
    SIZE_CHANGE_ROASTS,
    CATEGORY_LABELS
  };
})();

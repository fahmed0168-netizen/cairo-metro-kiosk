/* Cairo Metro network data for the kiosk game.
   One place for the station list, the lines, the fares and the pass prices.
   Replace a station name here and every screen follows. */
window.METRO = (function () {
  // [id, arabic, english]
  var S = [
    // Line 1, El Marg El Gedida to Helwan (35 stations)
    ["el_marg_gedida", "المرج الجديدة", "El Marg El Gedida"],
    ["el_marg", "المرج", "El Marg"],
    ["ezbet_el_nakhl", "عزبة النخل", "Ezbet El Nakhl"],
    ["ain_shams", "عين شمس", "Ain Shams"],
    ["el_matareya", "المطرية", "El Matareya"],
    ["helmeyet_el_zaytoun", "حلمية الزيتون", "Helmeyet El Zaytoun"],
    ["hadayeq_el_zaytoun", "حدائق الزيتون", "Hadayeq El Zaytoun"],
    ["saray_el_qobba", "سراي القبة", "Saray El Qobba"],
    ["hammamat_el_qobba", "حمامات القبة", "Hammamat El Qobba"],
    ["kobri_el_qobba", "كوبري القبة", "Kobri El Qobba"],
    ["manshiet_el_sadr", "منشية الصدر", "Manshiet El Sadr"],
    ["el_demerdash", "الدمرداش", "El Demerdash"],
    ["ghamra", "الغمرة", "Ghamra"],
    ["el_shohadaa", "الشهداء", "El Shohadaa"],
    ["ahmed_orabi", "عرابي", "Ahmed Orabi"],
    ["nasser", "ناصر", "Nasser"],
    ["sadat", "السادات", "Sadat"],
    ["saad_zaghloul", "سعد زغلول", "Saad Zaghloul"],
    ["sayeda_zeinab", "السيدة زينب", "Sayeda Zeinab"],
    ["el_malek_el_saleh", "الملك الصالح", "El Malek El Saleh"],
    ["mar_girgis", "مار جرجس", "Mar Girgis"],
    ["el_zahraa", "الزهراء", "El Zahraa"],
    ["dar_el_salam", "دار السلام", "Dar El Salam"],
    ["hadayeq_el_maadi", "حدائق المعادي", "Hadayeq El Maadi"],
    ["el_maadi", "المعادي", "El Maadi"],
    ["thakanat_el_maadi", "ثكنات المعادي", "Thakanat El Maadi"],
    ["tora_el_balad", "طرة البلد", "Tora El Balad"],
    ["kozzika", "كوتسيكا", "Kozzika"],
    ["tora_el_asmant", "طرة الأسمنت", "Tora El Asmant"],
    ["el_maasara", "المعصرة", "El Maasara"],
    ["hadayeq_helwan", "حدائق حلوان", "Hadayeq Helwan"],
    ["wadi_hof", "وادي حوف", "Wadi Hof"],
    ["helwan_university", "جامعة حلوان", "Helwan University"],
    ["ain_helwan", "عين حلوان", "Ain Helwan"],
    ["helwan", "حلوان", "Helwan"],

    // Line 2, Shubra El Kheima to El Mounib (20 stations)
    ["shubra_el_kheima", "شبرا الخيمة", "Shubra El Kheima"],
    ["kolleyyet_el_zeraa", "كلية الزراعة", "Kolleyyet El Zeraa"],
    ["mezallat", "المظلات", "Mezallat"],
    ["khalafawy", "الخلفاوي", "Khalafawy"],
    ["st_teresa", "سانت تريزا", "St. Teresa"],
    ["road_el_farag", "روض الفرج", "Road El Farag"],
    ["masarra", "مسرة", "Masarra"],
    ["attaba", "العتبة", "Attaba"],
    ["mohamed_naguib", "محمد نجيب", "Mohamed Naguib"],
    ["opera", "الأوبرا", "Opera"],
    ["dokki", "الدقي", "Dokki"],
    ["el_bohoth", "البحوث", "El Bohoth"],
    ["cairo_university", "جامعة القاهرة", "Cairo University"],
    ["faisal", "فيصل", "Faisal"],
    ["el_giza", "الجيزة", "El Giza"],
    ["omm_el_masryeen", "أم المصريين", "Omm El Masryeen"],
    ["sakiat_mekky", "ساقية مكي", "Sakiat Mekky"],
    ["el_mounib", "المنيب", "El Mounib"],

    // Line 3, Adly Mansour to Rod El Farag and Cairo University (34 stations)
    ["adly_mansour", "عدلي منصور", "Adly Mansour"],
    ["el_haykestep", "الهايكستب", "El Haykestep"],
    ["omar_ibn_el_khattab", "عمر بن الخطاب", "Omar Ibn El Khattab"],
    ["qobaa", "قباء", "Qobaa"],
    ["hesham_barakat", "هشام بركات", "Hesham Barakat"],
    ["el_nozha", "النزهة", "El Nozha"],
    ["nadi_el_shams", "نادي الشمس", "Nadi El Shams"],
    ["alf_maskan", "ألف مسكن", "Alf Maskan"],
    ["heliopolis_square", "ميدان هليوبوليس", "Heliopolis Square"],
    ["haroun", "هارون", "Haroun"],
    ["el_ahram", "الأهرام", "Al Ahram"],
    ["koleyet_el_banat", "كلية البنات", "Koleyet El Banat"],
    ["stadium", "الاستاد", "Stadium"],
    ["fair_zone", "أرض المعارض", "Fair Zone"],
    ["abbassia", "العباسية", "Abbassia"],
    ["abdou_pasha", "عبده باشا", "Abdou Pasha"],
    ["el_geish", "الجيش", "El Geish"],
    ["bab_el_shaaria", "باب الشعرية", "Bab El Shaaria"],
    ["maspero", "ماسبيرو", "Maspero"],
    ["safaa_hegazy", "صفاء حجازي", "Safaa Hegazy"],
    ["kit_kat", "الكيت كات", "Kit Kat"],
    ["sudan", "السودان", "Sudan"],
    ["imbaba", "إمبابة", "Imbaba"],
    ["el_bohy", "البوهي", "El Bohy"],
    ["el_qawmia", "القومية", "El Qawmia"],
    ["ring_road", "الطريق الدائري", "Ring Road"],
    ["rod_el_farag_corridor", "محور روض الفرج", "Rod El Farag Corridor"],
    ["tawfikia", "التوفيقية", "Tawfikia"],
    ["wadi_el_nile", "وادي النيل", "Wadi El Nile"],
    ["gamet_el_dowal", "جامع الدول", "Gamet El Dowal"],
    ["boulak_el_dakrour", "بولاق الدكرور", "Boulak El Dakrour"]
  ];

  var stations = {};
  for (var i = 0; i < S.length; i++) stations[S[i][0]] = { id: S[i][0], ar: S[i][1], en: S[i][2] };

  var lines = [
    {
      id: "l1", name: "Line 1", nameAr: "الخط الأول", color: "#2f6fb0",
      stations: ["el_marg_gedida", "el_marg", "ezbet_el_nakhl", "ain_shams", "el_matareya",
        "helmeyet_el_zaytoun", "hadayeq_el_zaytoun", "saray_el_qobba", "hammamat_el_qobba",
        "kobri_el_qobba", "manshiet_el_sadr", "el_demerdash", "ghamra", "el_shohadaa",
        "ahmed_orabi", "nasser", "sadat", "saad_zaghloul", "sayeda_zeinab", "el_malek_el_saleh",
        "mar_girgis", "el_zahraa", "dar_el_salam", "hadayeq_el_maadi", "el_maadi",
        "thakanat_el_maadi", "tora_el_balad", "kozzika", "tora_el_asmant", "el_maasara",
        "hadayeq_helwan", "wadi_hof", "helwan_university", "ain_helwan", "helwan"]
    },
    {
      id: "l2", name: "Line 2", nameAr: "الخط الثاني", color: "#a8324a",
      stations: ["shubra_el_kheima", "kolleyyet_el_zeraa", "mezallat", "khalafawy",
        "st_teresa", "road_el_farag", "masarra", "el_shohadaa", "attaba", "mohamed_naguib",
        "sadat", "opera", "dokki", "el_bohoth", "cairo_university", "faisal", "el_giza",
        "omm_el_masryeen", "sakiat_mekky", "el_mounib"]
    },
    {
      id: "l3", name: "Line 3", nameAr: "الخط الثالث", color: "#3f8f4a",
      stations: ["adly_mansour", "el_haykestep", "omar_ibn_el_khattab", "qobaa",
        "hesham_barakat", "el_nozha", "nadi_el_shams", "alf_maskan", "heliopolis_square",
        "haroun", "el_ahram", "koleyet_el_banat", "stadium", "fair_zone", "abbassia",
        "abdou_pasha", "el_geish", "bab_el_shaaria", "attaba", "nasser", "maspero",
        "safaa_hegazy", "kit_kat", "sudan", "imbaba", "el_bohy", "el_qawmia", "ring_road",
        "rod_el_farag_corridor"]
    },
    {
      id: "l3b", name: "Line 3 branch", nameAr: "فرع الخط الثالث", color: "#3f8f4a", branch: true,
      stations: ["kit_kat", "tawfikia", "wadi_el_nile", "gamet_el_dowal",
        "boulak_el_dakrour", "cairo_university"]
    }
  ];

  return {
    windowStation: "el_marg_gedida",
    stations: stations,
    stationList: S,
    lines: lines,
    fares: [
      { maxStations: 9, price: 10, name: "yellow", css: "#d9b62c", paper: "#e8c53a" },
      { maxStations: 16, price: 12, name: "green", css: "#2f8f5b", paper: "#7cc08a" },
      { maxStations: 23, price: 15, name: "mauve", css: "#9a5fa6", paper: "#c39ac8" },
      { maxStations: 999, price: 20, name: "navy", css: "#2a3f7a", paper: "#7d90c9" }
    ],
    seniorFactor: 0.5,
    subscriptions: {
      quarterly: { label: "3 months", labelAr: "3 شهور", price: 1045 },
      yearly: { label: "1 year", labelAr: "سنة", price: 5100 },
      cardFee: 80,
      formFee: 5,
      documents: [
        { id: "photos", ar: "صورتان شخصيتان", en: "Two photos" },
        { id: "birth", ar: "صورة شهادة الميلاد", en: "Birth certificate copy" },
        { id: "form", ar: "استمارة الاشتراك", en: "Completed form" }
      ]
    }
  };
})();

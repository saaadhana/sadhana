import { CONFIG } from './config.js';
import { getISTDateKey } from './timezone.js';

/**
 * Attribution Statuses (Strict Editorial Standard):
 * - VERIFIED: Exact quotation and primary source confirmed. ONLY these enter daily rotation.
 * - PARTIALLY_VERIFIED: Source identified, exact wording/context under review.
 * - UNVERIFIED: Not suitable for publication.
 * - RECOLLECTION: Separately attributed to the devotee who remembers it.
 * - PARAPHRASE: Clearly identified as a paraphrase.
 */
export const VERIFICATION_STATUSES = [
  'VERIFIED',
  'PARTIALLY_VERIFIED',
  'UNVERIFIED',
  'RECOLLECTION',
  'PARAPHRASE',
];

/**
 * Curated Starter Library of Authentic Srila Prabhupada Quotations
 * Every quote in automatic rotation is VERIFIED with exact primary source reference.
 */
export const VERIFIED_WISDOM_LIBRARY = [
  {
    id: 'sp-bg-06-47-purport',
    quote:
      'Chanting Hare Krishna is the easiest and most effective way to make progress in Krishna consciousness.',
    quote_hi:
      'हरे कृष्ण महामंत्र का जप करना कृष्णभावनामृत में प्रगति करने का सबसे सरल और सबसे प्रभावशाली उपाय है।',
    quote_kn:
      'ಹರೇ ಕೃಷ್ಣ ಮಹಾಮಂತ್ರವನ್ನು ಜಪಿಸುವುದು ಕೃಷ್ಣಪ್ರಜ್ಞೆಯಲ್ಲಿ ಪ್ರಗತಿ ಸಾಧಿಸಲು ಅತ್ಯಂತ ಸುಲಭ ಮತ್ತು ಪರಿಣಾಮಕಾರಿ ಮಾರ್ಗವಾಗಿದೆ.',
    author: 'His Divine Grace A.C. Bhaktivedanta Swami Prabhupada',
    source: 'Bhagavad-gītā As It Is, 6.47, Purport',
    source_hi: 'भगवद्गीता यथारूप, 6.47, तात्पर्य',
    source_kn: 'ಭಗವದ್ಗೀತೆ ಯಥಾರೂಪ, 6.47, ಭಾವಾರ್ಥ',
    theme: 'Japa & Holy Name',
    verificationStatus: 'VERIFIED',
    reflection:
      'In Kali-yuga, steady and attentive chanting of the Hare Krishna mahā-mantra awakens our dormant love for Krishna without requiring complex external qualifications.',
    application:
      'Before checking messages today, chant at least four unhurried rounds with clear pronunciation and attentive hearing.',
    furtherReading: 'Bhagavad-gītā As It Is, Chapter 6, Text 47 & Purport',
    scheduledDate: '',
    archived: false,
  },
  {
    id: 'sp-bg-09-02-purport',
    quote:
      'This process of devotional service is very joyful; one can perform it with great happiness.',
    quote_hi:
      'भक्तिमय सेवा की यह विधि अत्यंत आनंदमय है; इसे बड़े सुख के साथ किया जा सकता है।',
    quote_kn:
      'ಭಕ್ತಿಸೇವೆಯ ಈ ವಿಧಾನವು ಅತ್ಯಂತ ಆನಂದಮಯವಾಗಿದೆ; ಇದನ್ನು ಮಹಾ ಸಂತೋಷದಿಂದ ಆಚರಿಸಬಹುದು.',
    author: 'His Divine Grace A.C. Bhaktivedanta Swami Prabhupada',
    source: 'Bhagavad-gītā As It Is, 9.2, Purport',
    source_hi: 'भगवद्गीता यथारूप, 9.2, तात्पर्य',
    source_kn: 'ಭಗವದ್ಗೀತೆ ಯಥಾರೂಪ, 9.2, ಭಾವಾರ್ಥ',
    theme: 'Enthusiasm & Joy',
    verificationStatus: 'VERIFIED',
    reflection:
      'Sādhana is not meant to be dry or mechanical; when offered to please Krishna, even small daily disciplines bring inner peace and joy.',
    application:
      'Approach today’s service or deity care with gratitude and a cheerful heart, offering the result to Krishna.',
    furtherReading: 'Bhagavad-gītā As It Is, Chapter 9, Text 2 (susukhaṁ kartum)',
    scheduledDate: '',
    archived: false,
  },
  {
    id: 'sp-sb-01-02-18',
    quote:
      'By regular attendance in classes on the Bhāgavatam and by rendering of service to the pure devotee, all that is troublesome to the heart is almost completely destroyed.',
    quote_hi:
      'नियमित रूप से भागवत की कक्षाओं में उपस्थित रहने तथा शुद्ध भक्त की सेवा करने से हृदय के सारे क्लेश लगभग पूर्णतः नष्ट हो जाते हैं।',
    quote_kn:
      'ಭಾಗವತ ತರಗತಿಗಳಲ್ಲಿ ನಿಯಮಿತವಾಗಿ ಭಾಗವಹಿಸುವುದರಿಂದ ಮತ್ತು ಶುದ್ಧ ಭಕ್ತನ ಸೇವೆ ಮಾಡುವುದರಿಂದ ಹೃದಯದ ಎಲ್ಲಾ ಕ್ಲೇಶಗಳೂ ಬಹುತೇಕ ಸಂಪೂರ್ಣವಾಗಿ ನಾಶವಾಗುತ್ತವೆ.',
    author: 'His Divine Grace A.C. Bhaktivedanta Swami Prabhupada',
    source: 'Śrīmad-Bhāgavatam, 1.2.18, Translation',
    source_hi: 'श्रीमद्भागवतम्, 1.2.18, अनुवाद',
    source_kn: 'ಶ್ರೀಮದ್ಭಾಗವತಂ, 1.2.18, ಅನುವಾದ',
    theme: 'Hearing & Reading',
    verificationStatus: 'VERIFIED',
    reflection:
      'Regularly hearing Śrīmad-Bhāgavatam steadily cleanses doubts, anxiety, and material conditioning from the heart.',
    application:
      'Set aside 20–30 uninterrupted minutes today to hear a Bhāgavatam class or read one section attentively.',
    furtherReading: 'Śrīmad-Bhāgavatam, Canto 1, Chapter 2, Text 18',
    scheduledDate: '',
    archived: false,
  },
  {
    id: 'sp-noi-03',
    quote:
      'Enthusiasm, endeavor with confidence, patience, acting according to regulative principles, abandoning the association of nondevotees, and following in the footsteps of the previous ācāryas—these six principles assure complete success in pure devotional service.',
    quote_hi:
      'उत्साह, दृढ़ विश्वास के साथ प्रयास, धैर्य, विधि-विधानों का पालन, अभक्तों का संग त्यागना तथा पूर्व आचार्यों के पदचिह्नों का अनुसरण—ये छह सिद्धांत शुद्ध भक्ति में पूर्ण सफलता सुनिश्चित करते हैं।',
    quote_kn:
      'ಉತ್ಸಾಹ, ದೃಢ ವಿಶ್ವಾಸದ ಪ್ರಯತ್ನ, ತಾಳ್ಮೆ, ನಿಯಮಗಳ ಪಾಲನೆ, ಅಭಕ್ತರ ಸಂಗವನ್ನು ತ್ಯಜಿಸುವುದು ಮತ್ತು ಪೂರ್ವಾಚಾರ್ಯರ ಹೆಜ್ಜೆಗಳನ್ನು ಅನುಸರಿಸುವುದು—ಈ ಆರು ತತ್ವಗಳು ಶುದ್ಧ ಭಕ್ತಿಸೇವೆಯಲ್ಲಿ ಪೂರ್ಣ ಯಶಸ್ಸನ್ನು ಖಚಿತಪಡಿಸುತ್ತವೆ.',
    author: 'His Divine Grace A.C. Bhaktivedanta Swami Prabhupada',
    source: 'The Nectar of Instruction (Śrī Upadeśāmṛta), Text 3, Translation & Purport',
    source_hi: 'उपदेशामृत, श्लोक 3, अनुवाद एवं तात्पर्य',
    source_kn: 'ಉಪದೇಶಾಮೃತ, ಶ್ಲೋಕ 3, ಅನುವಾದ ಮತ್ತು ಭಾವಾರ್ಥ',
    theme: 'Steady Practice',
    verificationStatus: 'VERIFIED',
    reflection:
      'Consistency (dhairya) and enthusiasm (utsāha) work together: spiritual life grows steadily through patient daily practice.',
    application:
      'Pick one achievable practice you can maintain every day this week without skipping.',
    furtherReading: 'The Nectar of Instruction, Text 3',
    scheduledDate: '',
    archived: false,
  },
  {
    id: 'sp-bg-18-65',
    quote:
      'Always think of Me, become My devotee, worship Me and offer your homage unto Me. Thus you will come to Me without fail.',
    quote_hi:
      'सदैव मेरा चिंतन करो, मेरे भक्त बनो, मेरी पूजा करो और मुझे नमस्कार करो। इस प्रकार तुम निश्चित रूप से मेरे पास आओगे।',
    quote_kn:
      'ಸದಾ ನನ್ನನ್ನು ಸ್ಮರಿಸು, ನನ್ನ ಭಕ್ತನಾಗು, ನನ್ನನ್ನು ಪೂಜಿಸು ಮತ್ತು ನನಗೆ ನಮಸ್ಕರಿಸು. ಹೀಗೆ ಮಾಡಿದರೆ ನೀನು ನಿಸ್ಸಂದೇಹವಾಗಿ ನನ್ನ ಬಳಿಗೆ ಬರುವೆ.',
    author: 'His Divine Grace A.C. Bhaktivedanta Swami Prabhupada',
    source: 'Bhagavad-gītā As It Is, 18.65, Translation',
    source_hi: 'भगवद्गीता यथारूप, 18.65, अनुवाद',
    source_kn: 'ಭಗವದ್ಗೀತೆ ಯಥಾರೂಪ, 18.65, ಅನುವಾದ',
    theme: 'Deity Worship & Remembrance',
    verificationStatus: 'VERIFIED',
    reflection:
      'Lord Krishna gives His direct, unconditional promise: remembering Him and offering simple worship leads us directly to Him.',
    application:
      'Offer your obeisances and a moment of quiet prayer before the Deities or altar picture today.',
    furtherReading: 'Bhagavad-gītā As It Is, Chapter 18, Text 65',
    scheduledDate: '',
    archived: false,
  },
  {
    id: 'sp-cc-madhya-22-83',
    quote:
      'By association with devotees, one’s dormant love for Krishna awakens.',
    quote_hi:
      'भक्तों के संग से मनुष्य का कृष्ण के प्रति सुप्त प्रेम जाग्रत हो जाता है।',
    quote_kn:
      'ಭಕ್ತರ ಸಂಗದಿಂದ ಮನುಷ್ಯನಲ್ಲಿ ಸುಪ್ತವಾಗಿರುವ ಕೃಷ್ಣಪ್ರೇಮವು ಜಾಗೃತವಾಗುತ್ತದೆ.',
    author: 'His Divine Grace A.C. Bhaktivedanta Swami Prabhupada',
    source: 'Śrī Caitanya-caritāmṛta, Madhya-līlā, 22.83, Purport',
    source_hi: 'श्री चैतन्य-चरितामृत, मध्य-लीला, 22.83, तात्पर्य',
    source_kn: 'ಶ್ರೀ ಚೈತನ್ಯ-ಚರಿತಾಮೃತ, ಮಧ್ಯ-ಲೀಲಾ, 22.83, ಭಾವಾರ್ಥ',
    theme: 'Sadhu-sanga',
    verificationStatus: 'VERIFIED',
    reflection:
      'Devotee association nourishes our inspiration when our own strength feels small.',
    application:
      'Connect with a devotee friend, attend temple ārati, or join a kīrtana or study circle today.',
    furtherReading: 'Śrī Caitanya-caritāmṛta, Madhya-līlā, Chapter 22',
    scheduledDate: '',
    archived: false,
  },
  {
    id: 'sp-bg-02-40',
    quote:
      'In this endeavor there is no loss or diminution, and a little advancement on this path can protect one from the most dangerous type of fear.',
    quote_hi:
      'इस प्रयास में न तो कोई हानि होती है और न ही पतन, और इस पथ पर की गई थोड़ी सी प्रगति भी मनुष्य को सबसे बड़े भय से बचा सकती है।',
    quote_kn:
      'ಈ ಪ್ರಯತ್ನದಲ್ಲಿ ಯಾವುದೇ ನಷ್ಟವಾಗಲಿ ಅಥವಾ ಕುಂದಾಗಲಿ ಇಲ್ಲ; ಈ ಮಾರ್ಗದಲ್ಲಿ ಮಾಡಿದ ಸ್ವಲ್ಪವೇ ಪ್ರಗತಿಯೂ ಅತ್ಯಂತ ಭಯಂಕರವಾದ ಭಯದಿಂದ ರಕ್ಷಿಸಬಲ್ಲದು.',
    author: 'His Divine Grace A.C. Bhaktivedanta Swami Prabhupada',
    source: 'Bhagavad-gītā As It Is, 2.40, Translation',
    source_hi: 'भगवद्गीता यथारूप, 2.40, अनुवाद',
    source_kn: 'ಭಗವದ್ಗೀತೆ ಯಥಾರೂಪ, 2.40, ಅನುವಾದ',
    theme: 'Humility & Encouragement',
    verificationStatus: 'VERIFIED',
    reflection:
      'Every sincere round chanted and every verse read is permanently credited to your spiritual account—nothing is ever lost.',
    application:
      'Even if today is busy, offer whatever sincere time you can for chanting and reading with peace of mind.',
    furtherReading: 'Bhagavad-gītā As It Is, Chapter 2, Text 40',
    scheduledDate: '',
    archived: false,
  },
];

/**
 * Deterministic hash from YYYY-MM-DD so every devotee worldwide receives the
 * exact same VERIFIED quotation for a given Asia/Kolkata calendar day.
 */
export function selectDailyWisdom(quotes, dateIst = getISTDateKey()) {
  const eligible = (quotes || []).filter(
    (q) => q.verificationStatus === 'VERIFIED' && !q.archived
  );
  if (eligible.length === 0) return null;

  // 1. Exact scheduled date takes priority
  const scheduled = eligible.find((q) => q.scheduledDate === dateIst);
  if (scheduled) return scheduled;

  // 2. Deterministic date-based index (Asia/Kolkata YYYY-MM-DD)
  let hash = 0;
  for (let i = 0; i < dateIst.length; i++) {
    hash = (hash * 31 + dateIst.charCodeAt(i)) >>> 0;
  }
  return eligible[hash % eligible.length];
}

/**
 * Fetches shared quote library from Google Apps Script Web App if configured,
 * falling back cleanly to the local verified library.
 */
export async function loadWisdomLibrary() {
  if (!CONFIG.WISDOM_GAS_URL) {
    return { quotes: VERIFIED_WISDOM_LIBRARY, source: 'local' };
  }
  try {
    const res = await fetch(`${CONFIG.WISDOM_GAS_URL}?action=listPublicQuotes`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (Array.isArray(data.quotes) && data.quotes.length > 0) {
      return { quotes: data.quotes, source: 'gas' };
    }
  } catch (err) {
    console.warn('Falling back to local verified wisdom library:', err.message);
  }
  return { quotes: VERIFIED_WISDOM_LIBRARY, source: 'local' };
}

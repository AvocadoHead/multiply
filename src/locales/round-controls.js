export const roundControls = {
  he: {
    round:'הסיבוב הזה', compare:'השוואת זמנים', local:'במכשיר הזה', world:'בעולם',
    personalRank:'מקום במכשיר הזה', best:'שיא במכשיר', previous:'מול הסיבוב הקודם',
    start:'להתחיל', ready:'מוכנים?', readyHint:'השעון יתחיל בלחיצה.',
    restart:'סיבוב חדש', classic:'חזרה ל־1–10', pause:'השהיה', resume:'המשך',
    classicStart:'להכין 1–10', sameStart:'להכין לוח זה', replaces:'סיבוב חדש מחליף את ההתקדמות בלוח שנבחר. תוצאות קודמות נשמרות.',
    waiting:'הדירוג המקוון ללוח הזה עדיין לא זמין. התוצאות האישיות נשמרות במכשיר.',
    selfReported:'דירוג ידידותי לפי זמן משחק פעיל, בהצטרפות מרצון.',
  },
  ur: {
    round:'یہ راؤنڈ', compare:'اوقات کا موازنہ', local:'اس ڈیوائس پر', world:'دنیا بھر میں',
    personalRank:'اس ڈیوائس پر درجہ', best:'اس ڈیوائس کا بہترین وقت', previous:'پچھلے راؤنڈ سے موازنہ',
    start:'شروع کریں', ready:'تیار ہیں؟', readyHint:'شروع کرتے ہی گھڑی چلنے لگے گی۔',
    restart:'نیا راؤنڈ', classic:'1–10 پر واپس جائیں', pause:'روکیں', resume:'جاری رکھیں',
    classicStart:'1–10 کا راؤنڈ تیار کریں', sameStart:'یہی جدول تیار کریں', replaces:'نیا راؤنڈ منتخب جدول کی موجودہ پیش رفت کی جگہ لے گا۔ پچھلے نتائج محفوظ رہیں گے۔',
    waiting:'اس جدول کی آن لائن درجہ بندی ابھی دستیاب نہیں۔ ذاتی نتائج اس ڈیوائس پر محفوظ رہیں گے۔',
    selfReported:'یہ دوستانہ درجہ بندی اصل کھیل کے وقت پر مبنی ہے۔ شرکت اختیاری ہے۔',
  },
  en: {
    round:'This round', compare:'Compare times', local:'This device', world:'Worldwide',
    personalRank:'Rank on this device', best:'Device best', previous:'vs. previous round',
    start:'Start', ready:'Ready?', readyHint:'The clock starts when you press Start.',
    restart:'New round', classic:'Back to 1–10', pause:'Pause', resume:'Resume',
    classicStart:'Ready a 1–10 round', sameStart:'Ready this board', replaces:'A new round replaces progress on the selected board. Past results are kept.',
    waiting:'Online rankings for this board aren’t available yet. Personal results stay on this device.',
    selfReported:'Friendly, opt-in rankings by active playing time.',
  },
}

export const roundText=locale=>roundControls[locale] || roundControls.en

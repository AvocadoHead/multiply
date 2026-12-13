"""Rebuild the offline answer dictionary on macOS with python3 scripts/numbers.py."""

import ctypes as c
import json
import subprocess
from pathlib import Path

from additional_numbers import additional
from indic_numbers import indic

ROOT = Path(__file__).resolve().parents[1]
LOCALES = subprocess.check_output(
    ["node", "-e", "import('./src/i18n.js').then(m=>console.log(m.locales.join(' ')))"],
    cwd=ROOT, text=True
).split()

icu = c.CDLL('/usr/lib/libicucore.dylib')
icu.unum_open.restype = c.c_void_p
icu.unum_getLocaleByType.restype = c.c_char_p


def spellout(tag):
    # ICU C API, UNUM_SPELLOUT = 5 and ULOC_ACTUAL_LOCALE = 0.
    status = c.c_int32()
    formatter = c.c_void_p(icu.unum_open(5, None, 0, tag.encode(), None, c.byref(status)))
    if not formatter:
        raise RuntimeError((tag, status.value))
    try:
        actual = icu.unum_getLocaleByType(formatter, 0, c.byref(status))
        if not actual or actual.decode().split('_')[0] != tag.split('-')[0]:
            return None  # Unavailable languages can silently become English or French.
        result = []
        buffer = c.create_string_buffer(512)
        for i in range(101):
            size = icu.unum_formatInt64(formatter, c.c_int64(i), buffer, 256, None, c.byref(status))
            if status.value > 0:
                raise RuntimeError((tag, i, status.value))
            text = buffer.raw[:2*size].decode('utf-16-le')
            result.append(text.replace('\u00ad', '').replace('\u200b', '').strip())
        return result
    finally:
        icu.unum_close(formatter)


def decimal(units, tens, hundred, joiner=' ', teens=''):
    # Only for languages where compounds follow a regular additive pattern.
    digits = units.split()
    decades = tens.split()
    assert len(digits) == 10 and len(decades) == 9
    values = digits + [decade + (joiner + digits[i] if i else '')
                       for decade in decades for i in range(10)] + [hundred]
    if teens:
        assert len(teens.split()) == 9
        values[11:20] = teens.split()
    return [value.replace('_', ' ') for value in values]


# Additional regular systems absent from the system spell-out rules. Underscores
# join words in a single number. Lao ICU mixes Thai into 0 and 100.
manual = {
    'bn': '''শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয়
             দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ
             বিশ একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আটাশ ঊনত্রিশ
             ত্রিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ ঊনচল্লিশ
             চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ
             পঞ্চাশ একান্ন বাহান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন ঊনষাট
             ষাট একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি ঊনসত্তর
             সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর ঊনআশি
             আশি একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি আটাশি ঊননব্বই
             নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই একশো'''.split(),
    'ur': '''صفر ایک دو تین چار پانچ چھ سات آٹھ نو
             دس گیارہ بارہ تیرہ چودہ پندرہ سولہ سترہ اٹھارہ انیس
             بیس اکیس بائیس تئیس چوبیس پچیس چھبیس ستائیس اٹھائیس انتیس
             تیس اکتیس بتیس تینتیس چونتیس پینتیس چھتیس سینتیس اڑتیس انتالیس
             چالیس اکتالیس بیالیس تینتالیس چوالیس پینتالیس چھیالیس سینتالیس اڑتالیس انچاس
             پچاس اکیاون باون ترپن چوّن پچپن چھپن ستاون اٹھاون انسٹھ
             ساٹھ اکسٹھ باسٹھ تریسٹھ چونسٹھ پینسٹھ چھیاسٹھ سڑسٹھ اڑسٹھ انہتر
             ستر اکہتر بہتر تہتر چوہتر پچھتر چھہتر ستتر اٹھہتر اناسی
             اسی اکیاسی بیاسی تراسی چوراسی پچاسی چھیاسی ستاسی اٹھاسی نواسی
             نوے اکانوے بانوے ترانوے چورانوے پچانوے چھیانوے ستانوے اٹھانوے ننانوے سو'''.split(),
    'te': decimal('సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది',
                  'పది ఇరవై ముప్పై నలభై యాభై అరవై డెబ్బై ఎనభై తొంభై', 'వంద', ' ',
                  'పదకొండు పన్నెండు పదమూడు పద్నాలుగు పదిహేను పదహారు పదిహేడు పద్దెనిమిది పంతొమ్మిది'),
    'mn': decimal('тэг нэг хоёр гурав дөрөв тав зургаа долоо найм ес',
                  'арван хорин гучин дөчин тавин жаран далан наян ерэн', 'нэг зуу'),
    'jv': decimal('nol siji loro telu papat lima enem pitu wolu sanga',
                  'sepuluh rong_puluh telung_puluh patang_puluh seket sewidak pitung_puluh wolung_puluh sangang_puluh',
                  'satus', ' ', 'sewelas rolas telulas patbelas limalas nembelas pitulas wolulas sangalas'),
    'yi': decimal('נול איינס צוויי דריי פיר פינף זעקס זיבן אַכט ניין',
                  'צען צוואַנציק דרייסיק פֿערציק פֿופֿציק זעכציק זיבעציק אַכציק נײַנציק', 'הונדערט', ' ',
                  'עלף צוועלף דרייצן פֿערצן פֿופֿצן זעכצן זיבעצן אַכצן נײַנצן'),
    'fy': decimal('nul ien twa trije fjouwer fiif seis sân acht njoggen',
                  'tsien tweintich tritich fjirtich fyftich sechstich santich tachtich njoggentich',
                  'hûndert', '', 'alve tolve trettjin fjirtjin fyftjin sechstjin santjin achttjin njoggentjin'),
    'rm': decimal('null in dus trais quatter tschintg sis set otg nov',
                  'diesch ventg trenta quaranta tschuncanta sessanta settanta otganta novanta',
                  'tschient', '', 'indesch dudesch tredesch quattordesch quindesch sedesch deschset deschdotg deschnov'),
    'co': decimal('zeru unu dui trè quattru cinque sei sette ottu nove',
                  'dece vinti trenta quaranta cinquanta sessanta settanta ottanta novanta',
                  'centu', '', 'ondeci dodeci tredeci quattordeci quindeci sedeci diciassette diciottu dicennove'),
    'ig': decimal('efu otu abụọ atọ anọ ise isii asaa asatọ itoolu',
                  'iri iri_abụọ iri_atọ iri_anọ iri_ise iri_isii iri_asaa iri_asatọ iri_itoolu', 'otu narị', ' na '),
    'rw': decimal('zeru rimwe kabiri gatatu kane gatanu gatandatu karindwi umunani icyenda',
                  'icumi makumyabiri mirongo_itatu mirongo_ine mirongo_itanu mirongo_itandatu mirongo_irindwi mirongo_umunani mirongo_icyenda',
                  'ijana', ' na '),
    'to': decimal('noa taha ua tolu fā nima ono fitu valu hiva',
                  'hongofulu uofulu tolungofulu fāngofulu nimangofulu onongofulu fitungofulu valungofulu hivangofulu',
                  'teau', ' mā '),
    'fj': decimal('saiva dua rua tolu va lima ono vitu walu ciwa',
                  'tini ruasagavulu tolusagavulu vasagavulu limasagavulu onosagavulu vitusagavulu walusagavulu ciwasagavulu', 'dua na drau', ' ka '),
    'tpi': decimal('siro wan tu tri foa faiv sikis seven et nain',
                   'ten twenti teti foti fifti siksti seventi eti nainti', 'wan handet', ' ',
                   'ileven twelv tetin fotin fiftin sikstin seventin etin naintin'),
    'lo': decimal('ສູນ ໜຶ່ງ ສອງ ສາມ ສີ່ ຫ້າ ຫົກ ເຈັດ ແປດ ເກົ້າ',
                  'ສິບ ຊາວ ສາມສິບ ສີ່ສິບ ຫ້າສິບ ຫົກສິບ ເຈັດສິບ ແປດສິບ ເກົ້າສິບ', 'ໜຶ່ງຮ້ອຍ', ''),
    'uz': decimal('nol bir ikki uch toʻrt besh olti yetti sakkiz toʻqqiz',
                  'oʻn yigirma oʻttiz qirq ellik oltmish yetmish sakson toʻqson', 'bir yuz'),
    'tk': decimal('nol bir iki üç dört bäş alty ýedi sekiz dokuz',
                  'on ýigrimi otuz kyrk elli altmyş ýetmiş segsen togsan', 'ýüz'),
    'tt': decimal('нуль бер ике өч дүрт биш алты җиде сигез тугыз',
                  'ун егерме утыз кырык илле алтмыш җитмеш сиксән туксан', 'йөз'),
    'ug': decimal('نۆل بىر ئىككى ئۈچ تۆت بەش ئالتە يەتتە سەككىز توققۇز',
                  'ئون يىگىرمە ئوتتۇز قىرىق ئەللىك ئاتمىش يەتمىش سەكسەن توقسان', 'يۈز'),
    'ku': decimal('sifir yek du sê çar pênc şeş heft heşt neh',
                  'deh bîst sî çil pêncî şêst heftê heştê nod', 'sed', ' û ',
                  'yanzdeh diwanzdeh sêzdeh çardeh panzdeh şanzdeh hivdeh hejdeh nozdeh'),
    'ckb': decimal('سفر یەک دوو سێ چوار پێنج شەش حەوت هەشت نۆ',
                   'دە بیست سی چل پەنجا شەست حەفتا هەشتا نەوەد', 'سەد', ' و ',
                   'یازدە دوازدە سێزدە چواردە پازدە شازدە حەڤدە هەژدە نۆزدە'),
    'tg': decimal('сифр як ду се чор панҷ шаш ҳафт ҳашт нӯҳ',
                  'даҳ бист сӣ чил панҷоҳ шаст ҳафтод ҳаштод навад', 'сад', 'у ',
                  'ёздаҳ дувоздаҳ сенздаҳ чордаҳ понздаҳ шонздаҳ ҳабдаҳ ҳаждаҳ нуздаҳ'),
    'gl': decimal('cero un dous tres catro cinco seis sete oito nove',
                  'dez vinte trinta corenta cincuenta sesenta setenta oitenta noventa', 'cen', ' e ',
                  'once doce trece catorce quince dezaseis dezasete dezaoito dezanove'),
    'la': decimal('nihil unus duo tres quattuor quinque sex septem octo novem',
                  'decem viginti triginta quadraginta quinquaginta sexaginta septuaginta octoginta nonaginta',
                  'centum', ' ', 'undecim duodecim tredecim quattuordecim quindecim sedecim septendecim duodeviginti undeviginti'),
    'mi': decimal('kore tahi rua toru whā rima ono whitu waru iwa',
                  'tekau rua_tekau toru_tekau whā_tekau rima_tekau ono_tekau whitu_tekau waru_tekau iwa_tekau',
                  'kotahi rau', ' mā '),
    'sm': decimal('sela tasi lua tolu fā lima ono fitu valu iva',
                  'sefulu luasefulu tolusefulu fāsefulu limasefulu onosefulu fitusefulu valusefulu ivasefulu',
                  'selau', ' ma le '),
    'haw': decimal('ʻole ʻekahi ʻelua ʻekolu ʻehā ʻelima ʻeono ʻehiku ʻewalu ʻeiwa',
                   'ʻumi iwakālua kanakolu kanahā kanalima kanaono kanahiku kanawalu kanaiwa',
                   'hoʻokahi haneli', ' kūmā'),
    'hmn': decimal('xoom ib ob peb plaub tsib rau xya yim cuaj',
                   'kaum nees_nkaum peb_caug plaub_caug tsib_caug rau_caum xya_caum yim_caum cuaj_caum',
                   'ib puas'),
    'tet': decimal('zero ida rua tolu haat lima neen hitu ualu sia',
                   'sanulu rua_nulu tolu_nulu haat_nulu lima_nulu neen_nulu hitu_nulu ualu_nulu sia_nulu',
                   'atus ida', ' resin '),
    'ha': decimal('sifili ɗaya biyu uku huɗu biyar shida bakwai takwas tara',
                  'goma ashirin talatin arba’in hamsin sittin saba’in tamanin casa’in', 'ɗari', ' da ',
                  'goma_sha_ɗaya goma_sha_biyu goma_sha_uku goma_sha_huɗu goma_sha_biyar goma_sha_shida goma_sha_bakwai goma_sha_takwas goma_sha_tara'),
    'ln': decimal('zero moko mibale misato minei mitano motoba nsambo mwambe libwa',
                  'zomi ntuku_mibale ntuku_misato ntuku_minei ntuku_mitano ntuku_motoba ntuku_nsambo ntuku_mwambe ntuku_libwa', 'nkama moko', ' na '),
    'eu': decimal('zero bat bi hiru lau bost sei zazpi zortzi bederatzi',
                  'hamar hogei hogeita_hamar berrogei berrogeita_hamar hirurogei hirurogeita_hamar laurogei laurogeita_hamar',
                  'ehun', 'ta ', 'hamaika hamabi hamahiru hamalau hamabost hamasei hamazazpi hemezortzi hemeretzi'),
}
for i, word in enumerate('арав хорь гуч дөч тавь жар дал ная ер'.split(), 1):
    manual['mn'][i * 10] = word
manual['jv'][21:30] = 'selikur rolikur telulikur patlikur selawe nemlikur pitulikur wolulikur sangalikur'.split()
for tag, units, joiner in [
    ('yi', 'איין צוויי דריי פיר פינף זעקס זיבן אַכט ניין', ' און '),
    ('fy', 'ien twa trije fjouwer fiif seis sân acht njoggen', 'en'),
]:
    for i in range(20, 100, 10):
        for j, word in enumerate(units.split(), 1):
            manual[tag][i+j] = word + joiner + manual[tag][i]
for i in range(20, 100):
    if i % 10 in [1, 8]:
        manual['co'][i] = manual['co'][i - i % 10][:-1] + manual['co'][i % 10]
for i in range(11, 100):
    manual['rw'][i] = manual['rw'][i].replace(' na u', ' n’u').replace(' na i', ' n’i')
for i in range(11, 100, 10):
    manual['lo'][i] = manual['lo'][i][:-len('ໜຶ່ງ')] + 'ເອັດ'
for i in range(30, 40):
    manual['tg'][i] = manual['tg'][i].replace('сӣу', 'сию')
for i in range(30, 100):
    if (i // 10) % 2:
        manual['eu'][i] = manual['eu'][i // 20 * 20] + 'ta ' + manual['eu'][10 + i % 10]
for i in range(11, 100):
    manual['haw'][i] = manual['haw'][i].replace('kūmāʻe', 'kūmā')

manual.update(additional)
manual.update(indic)
table = {}
for tag in LOCALES:
    words = manual.get(tag) or spellout(tag)
    if words is None:
        raise RuntimeError(f'Missing spell-out data for {tag}')
    assert len(words) == len(set(words)) == 101 and all(words), tag
    assert tag == 'en' or words[42] != 'forty-two', tag
    table[tag] = words

rows = [f'  "{key}":' + json.dumps(words, ensure_ascii=False, separators=(',', ':')) for key, words in table.items()]
(ROOT / 'src/locales/numbers.json').write_text('{\n' + ',\n'.join(rows) + '\n}\n', encoding='utf-8')
print(f'Generated {len(table)} of {len(LOCALES)} locales ({len(manual)} hand-built)')

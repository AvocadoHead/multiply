"""Cardinal answers for locales without macOS ICU spell-out data.

One common counting form per value, rather than every dialect or noun class.
Reference tables for numeral systems and regional variations
https://www.omniglot.com/language/numbers/
https://manifold.uhpress.hawaii.edu/read/ilokano-lessons/section/1ba3763d-4893-4e3a-b96e-5654ca559348
https://yoruba.mofeko.com/numbers.html
"""


def tokens(row):
    return [s.replace('_', ' ') for s in row.split()]


def series(units, tens, hundred, join=' ', *, stems=None, endings=None, teens=None, reverse=False):
    digits = tokens(units)
    decades = tokens(tens)
    compound = tokens(stems) if stems else decades
    tails = tokens(endings) if endings else digits[1:]
    assert len(digits) == 10 and len(decades) == len(compound) == len(tails) == 9
    result = digits.copy()
    for decade, stem in zip(decades, compound):
        result.append(decade)
        for tail in tails:
            result.append(tail + join + stem if reverse else stem + join + tail)
    if teens:
        assert len(tokens(teens)) == 9
        result[11:20] = tokens(teens)
    return result + [hundred]


additional = {
    'kn': series('ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು',
                 'ಹತ್ತು ಇಪ್ಪತ್ತು ಮೂವತ್ತು ನಲವತ್ತು ಐವತ್ತು ಅರವತ್ತು ಎಪ್ಪತ್ತು ಎಂಬತ್ತು ತೊಂಬತ್ತು', 'ನೂರು', '',
                 stems='ಹತ ಇಪ್ಪತ್ತ ಮೂವತ್ತ ನಲವತ್ತ ಐವತ್ತ ಅರವತ್ತ ಎಪ್ಪತ್ತ ಎಂಬತ್ತ ತೊಂಬತ್ತ',
                 endings='ೊಂದು ೆರಡು ಮೂರು ನಾಲ್ಕು ೈದು ಾರು ೇಳು ೆಂಟು ೊಂಬತ್ತು',
                 teens='ಹನ್ನೊಂದು ಹನ್ನೆರಡು ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಹದಿನಾರು ಹದಿನೇಳು ಹದಿನೆಂಟು ಹತ್ತೊಂಬತ್ತು'),
    'ml': series('പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒൻപത്',
                 'പത്ത് ഇരുപത് മുപ്പത് നാൽപ്പത് അമ്പത് അറുപത് എഴുപത് എൺപത് തൊണ്ണൂറ്', 'നൂറ്', '',
                 stems='പത്തി ഇരുപത്തി മുപ്പത്തി നാൽപ്പത്തി അമ്പത്തി അറുപത്തി എഴുപത്തി എൺപത്തി തൊണ്ണൂറ്റി',
                 endings='യൊന്ന് രണ്ട് മൂന്ന് നാല് യഞ്ച് യാറ് യേഴ് യെട്ട് യൊൻപത്',
                 teens='പതിനൊന്ന് പന്ത്രണ്ട് പതിമൂന്ന് പതിനാല് പതിനഞ്ച് പതിനാറ് പതിനേഴ് പതിനെട്ട് പത്തൊൻപത്'),
    'si': series('බින්දුව එක දෙක තුන හතර පහ හය හත අට නවය',
                 'දහය විස්ස තිහ හතලිහ පනහ හැට හැත්තෑව අසූව අනූව', 'සීය',
                 stems='දහ විසි තිස් හතලිස් පනස් හැට හැත්තෑ අසූ අනූ',
                 teens='එකොළහ දොළහ දහතුන දහහතර පහළොව දහසය දහහත දහඅට දහනවය'),
    'gd': series('neoni aon dhà trì ceithir còig sia seachd ochd naoi',
                 'deich fichead trithead ceathrad caogad seasgad seachdad ochdad naochad', 'ceud', ' ’s a ',
                 endings='haon dhà trì ceithir còig sia seachd hochd naoi',
                 teens='aon_deug dà_dheug trì_deug ceithir_deug còig_deug sia_deug seachd_deug ochd_deug naoi_deug'),
    'zu': series('iqanda kunye kubili kuthathu kune kuhlanu isithupha isikhombisa isishiyagalombili isishiyagalolunye',
                 'ishumi amashumi_amabili amashumi_amathathu amashumi_amane amashumi_amahlanu amashumi_ayisithupha amashumi_ayisikhombisa amashumi_ayisishiyagalombili amashumi_ayisishiyagalolunye',
                 'ikhulu', endings='nanye nambili nantathu nane nanhlanu nesithupha nesikhombisa nesishiyagalombili nesishiyagalolunye'),
    'xh': series('unothi inye zimbini zintathu zine zintlanu zintandathu isixhenxe sisibhozo lithoba',
                 'lishumi amashumi_amabini amashumi_amathathu amashumi_amane amashumi_amahlanu amashumi_amathandathu amashumi_asixhenxe amashumi_asibhozo amashumi_alithoba',
                 'likhulu', endings='ananye anesibini anesithathu anesine anesihlanu anesithandathu anesixhenxe anesibhozo anethoba',
                 teens='lishumi_elinanye lishumi_elinesibini lishumi_elinesithathu lishumi_elinesine lishumi_elinesihlanu lishumi_elinesithandathu lishumi_elinesixhenxe lishumi_elinesibhozo lishumi_elinethoba'),
    'so': series('eber kow laba saddex afar shan lix toddoba siddeed sagaal',
                 'toban labaatan soddon afartan konton lixdan toddobaatan siddeetan sagaashan', 'boqol', ' iyo ', reverse=True),
    'mg': series('aotra iray roa telo efatra dimy enina fito valo sivy',
                 'folo roapolo telopolo efapolo dimampolo enimpolo fitopolo valopolo sivifolo', 'zato', ' amby ',
                 endings='iraika roa telo efatra dimy enina fito valo sivy', reverse=True),
    'om': series('duwwaa tokko lama sadii afur shan jaʼa torba saddeet sagal',
                 'kudhan digdama soddoma afurtama shantama jaatama torbaatama saddeettama sagaltama', 'dhibba',
                 stems='kudha digdamii soddomii afurtamii shantamii jaatamii torbaatamii saddeettamii sagaltamii'),
    'sn': series('ziro motsi piri tatu china shanu tanhatu nomwe sere pfumbamwe',
                 'gumi makumi_maviri makumi_matatu makumi_mana makumi_mashanu makumi_matanhatu makumi_manomwe makumi_masere makumi_mapfumbamwe',
                 'zana', endings='neimwe nembiri nenhatu neina neshanu nenhanhatu nenomwe nesere nepfumbamwe'),
    'st': series('lefela nngwe pedi tharo nne hlano tshelela supa robedi robong',
                 'leshome mashome_a_mabedi mashome_a_mararo mashome_a_mane mashome_a_mahlano mashome_a_tsheletseng mashome_a_supa mashome_a_robedi mashome_a_robong',
                 'lekgolo', ' a ', endings='motso_o_le_mong metso_e_mmedi metso_e_meraro metso_e_mene metso_e_mehlano metso_e_tsheletseng metso_e_supileng metso_e_robedi metso_e_robong'),
    'tn': series('lefela nngwe pedi tharo nne tlhano thataro supa robedi robongwe',
                 'lesome masome_a_mabedi masome_a_mararo masome_a_mane masome_a_matlhano masome_a_marataro masome_a_masupa masome_a_marobedi masome_a_marobongwe',
                 'lekgolo', ' le ', endings='bongwe bobedi boraro bone botlhano borataro bosupa borobedi borobongwe'),
    'lg': series('zeero emu bbiri ssatu nnya ttaano mukaaga musanvu munaana mwenda',
                 'kkumi abiri asatu ana ataano nkaaga nsanvu kinaana kyenda', 'kikumi', ' mu '),
    'ny': series('ziro chimodzi ziwiri zitatu zinayi zisanu zisanu_ndi_chimodzi zisanu_ndi_ziwiri zisanu_ndi_zitatu zisanu_ndi_zinayi',
                 'khumi makumi_awiri makumi_atatu makumi_anayi makumi_asanu makumi_asanu_ndi_limodzi makumi_asanu_ndi_awiri makumi_asanu_ndi_atatu makumi_asanu_ndi_anayi',
                 'zana', ' ndi '),
    'gn': series('mba’eve peteĩ mokõi mbohapy irundy po poteĩ pokõi poapy porundy',
                 'pa mokõipa mbohapypa irundypa popa poteĩpa pokõipa poapypa porundypa', 'sa',
                 teens='pateĩ pakõi pa’apy parundy papo papoteĩ papokõi papoapy paporundy'),
    'ceb': series('wala usa duha tulo upat lima unom pito walo siyam',
                  'napulo kawhaan katloan kap-atan kalim-an kan-uman kapitoan kawaloan kasiyaman', 'usa ka gatos', ' ug '),
    'ilo': series('sero maysa dua tallo uppat lima innem pito walo siam',
                  'sangapulo duapulo tallopulo uppat_a_pulo limapulo innem_a_pulo pitopulo walopulo siam_a_pulo', 'sangagasut', ' ket '),
    'oc': series('zèro un dos tres quatre cinc sièis sèt uèch nòu',
                 'dètz vint trenta quaranta cinquanta seissanta setanta ochanta nonanta', 'cent', '-',
                 teens='onze dotze tretze catòrze quinze setze dètz-e-sèt dètz-e-uèch dètz-e-nòu'),
    'pap': series('sero un dos tres kuater sinku sèis shete ocho nuebe',
                  'dies binti trinta kuarenta sinkuenta sesenta setenta ochenta nobenta', 'shen', '',
                  stems='dies binti trinti kuarenti sinkuenti sesenti setenti ochenti nobenti'),
}

for i in range(11, 20):
    additional['mg'][i] = additional['mg'][i].replace(' amby ', ' ambin’ny ')
    additional['st'][i] = additional['st'][i].replace('leshome a ', 'leshome le ')
    additional['lg'][i] = additional['lg'][i].replace(' mu ', ' na ').replace('na emu', 'n’emu')
    additional['oc'][i+10] = additional['oc'][i+10].replace('vint-', 'vint-e-')
additional['st'][11] = 'leshome le motso o mong'

# Haitian Creole reuses the teens after sixty and eighty.
ht = tokens('zèro en de twa kat senk sis sèt wit nèf dis onz douz trèz katòz kenz sèz disèt dizwit diznèf')
ht += tokens('ven venteyen vennde venntwa vennkat vennsenk vennsis vennsèt ventwit vennèf')
for tens in ('trant', 'karant', 'senkant', 'swasant'):
    ht.extend([tens, tens + 'eyen'])
    ht.extend(tens[:-1] + 'n' + suffix for suffix in ht[2:8])
    ht.extend([tens + 'wit', tens[:-1] + 'nèf'])
ht += tokens('swasanndis swasantonz swasanndouz swasantrèz swasannkatòz swasannkenz swasannsèz swasanndisèt swasanndizwit swasanndiznèf')
additional['ht'] = ht + ['katreven'] + ['katreven ' + word for word in ht[1:20]] + ['san']

# Yoruba counts up from one decade, then back from the next.
yo = tokens('òdo ọ̀kan èjì ẹ̀ta ẹ̀rin àrún ẹ̀fà èje ẹ̀jọ ẹ̀sán ẹ̀wá ọ̀kanlá èjìlá ẹ̀tàlá ẹ̀rìnlá ẹ̀ẹ́dógún')
for decade in tokens('ogún ọgbọ̀n ogójì àádọ́ta ọgọ́ta àádọ́rin ọgọ́rin àádọ́rùn-ún ọgọ́rùn-ún'):
    if len(yo) > 16:
        yo.append('àrùndínl' + decade)
    yo.extend(unit + 'dínl' + decade for unit in reversed(yo[1:5]))
    yo.append(decade)
    if len(yo) < 101:
        yo.extend(unit + 'lél' + decade for unit in yo[1:5])
additional['yo'] = yo

# Sanskrit has different sandhi in each decade.
# https://learn-sanskrit.org/tools/sanskrit-numbers/
sa = tokens('शून्यम् एकम् द्वे त्रीणि चत्वारि पञ्च षट् सप्त अष्ट नव दश एकादश द्वादश त्रयोदश चतुर्दश पञ्चदश षोडश सप्तदश अष्टादश नवदश')
for decade, prefixes in [
    ('विंशतिः', 'एक द्वा त्रयो चतुर् पञ्च षड् सप्त अष्टा नव'),
    ('त्रिंशत्', 'एक द्वा त्रयस् चतुस् पञ्च षट् सप्त अष्टा नव'),
    ('चत्वारिंशत्', 'एक द्वा त्रि चतुश् पञ्च षट् सप्त अष्ट नव'),
    ('पञ्चाशत्', 'एक द्वि त्रि चतुः पञ्च षट् सप्त अष्ट नव'),
    ('षष्टिः', 'एक द्वि त्रि चतुः पञ्च षट् सप्त अष्ट नव'),
    ('सप्ततिः', 'एक द्वि त्रि चतुः पञ्च षट् सप्त अष्ट नव'),
]:
    sa.append(decade)
    sa.extend(prefix + decade for prefix in tokens(prefixes))
sa += tokens('अशीतिः एकाशीतिः द्व्यशीतिः त्र्यशीतिः चतुरशीतिः पञ्चाशीतिः षडशीतिः सप्ताशीतिः अष्टाशीतिः नवाशीतिः')
additional['sa'] = sa + tokens('नवतिः एकनवतिः द्विनवतिः त्रिनवतिः चतुर्नवतिः पञ्चनवतिः षण्णवतिः सप्तनवतिः अष्टनवतिः नवनवतिः शतम्')

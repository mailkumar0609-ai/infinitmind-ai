"""Botany vs zoology (by NCERT chapter vocabulary) and question style, by rules."""
import re

BOT = r"""plant|plants|leaf|leaves|root|roots|stem|stems|flower|flowers|floral|petal|sepal|calyx|corolla|stamen|anther|pollen|pistil|ovary of
|ovule|embryo sac|endosperm|seed|seeds|fruit|fruits|germination|xylem|phloem|cambium|cortex of|stomata|stomatal|transpiration|photosynth|chlorophyll|chloroplast
|calvin|c3|c4|c₃|c₄|cam plant|rubisco|photorespiration|auxin|gibberellin|cytokinin|abscisic|ethylene|phytochrome|vernalization|photoperiod|nitrogen fixation|nodule
|rhizobium|frankia|mycorrhiza|algae|alga|bryophyt|pteridophyt|gymnosperm|angiosperm|moss|fern|liverwort|marchantia|funaria|selaginella|pinus|cycas|fungi|fungus
|lichen|bacteria|bacterium|virus|viroid|prion|mycoplasma|cyanobacteria|monera|protist|diatom|kingdom|taxonom|taxa|binomial|herbarium|botanical|family|solanaceae
|fabaceae|liliaceae|brassicaceae|placentation|aestivation|inflorescence|phyllotaxy|venation|monocot|dicot|annual ring|heartwood|periderm|cork|tissue culture
|mendel|monohybrid|dihybrid|test cross|linkage|crossing over|chromosom|meiosis|mitosis|cell cycle|cell division|dna|rna|gene|genetic code|codon|transcription
|translation|replication|operon|lac |mutation|polyploid|aneuploid|pedigree|sex-linked|x-linked|colour blind|haemophilia|down|turner|klinefelter|cell wall|mitochondri
|ribosome|golgi|endoplasmic|lysosome|vacuole|plastid|nucleus|nucleolus|plasma membrane|cell membrane|fluid mosaic|centriole|cilia|cytoskeleton|ecosystem|ecology
|population|community|biome|succession|food chain|food web|trophic|pyramid|productivity|decomposition|biodiversity|endemic|hotspot|red list|iucn|extinct|ex situ
|in situ|conservation|pollution|ozone|greenhouse|global warming|eutrophication|bod|biogeochemical|carbon cycle|phosphorus cycle|predation|competition|mutualism
|commensalism|parasitism|niche|ecological|environment|habitat|biosphere|plant breeding|green revolution|hybrid vigour|biofortification|single cell protein
|mineral|micronutrient|macronutrient|deficiency symptoms in plants|apomixis|parthenocarp|double fertili|pollination|self-incompatib|emasculation|tapetum|microspor
|megaspor|alternation of generation|haplontic|diplontic|sporophyte|gametophyte|respiration|glycolysis|krebs|tca|electron transport|fermentation|atp|nadph|growth
|plant growth|seedless|vegetative propagation|biofertili|biocontrol|biopesticide|biogas|methanogen|antibiotic|penicillin|yeast|dairy|cheese|bread|sewage"""

ZOO = r"""animal|animals|human|humans|man|woman|blood|heart|cardiac|artery|arteries|vein|venous|capillar|lymph|plasma protein|haemoglobin|rbc|wbc|erythrocyte|leucocyte
|platelet|clot|coagulat|kidney|nephron|urine|renal|excret|urea|liver|bile|pancrea|digest|stomach|intestin|duodenum|gastric|enzyme|saliva|teeth|dental|lung|alveol
|breath|respiratory volume|trachea|bronch|neuron|nerve|nervous|brain|cerebr|spinal|synapse|reflex|eye|retina|ear|cochlea|hormone|endocrine|pituitary|thyroid|adrenal
|insulin|glucagon|testis|testes|sperm|ovum|ova|ovar|menstrua|uterus|placenta|pregnan|foetus|fetus|embryo|gamete|fertilisation in human|contracepti|ivf|gift|zift
|icsi|amniocentesis|sexually transmitted|std|sti|muscle|skeletal|bone|joint|vertebra|rib|cartilage|actin|myosin|sarcomere|tissue|epitheli|connective|immun|antibod
|antigen|vaccin|aids|hiv|cancer|malaria|plasmodium|typhoid|disease|drug|alcohol|smok|addict|cockroach|frog|earthworm|insect|mosquito|chordat|vertebrate|mammal|reptil
|amphibia|aves|bird|fish|pisces|porifera|sponge|cnidaria|coelenterat|platyhelminth|aschelminth|annelid|arthropod|mollus|echinoderm|hemichordat|coelom|metamer
|notochord|evolution|darwin|lamarck|fossil|homolog|analog|natural selection|hardy|origin of life|miller|homo |hominid|adaptive radiation|biotechnology|recombinant
|restriction enzyme|vector|plasmid|cloning|pcr|gel electrophoresis|transgenic|gene therapy|bt toxin|bt cotton|rna interference|ada deficiency|biopiracy|gmo|elisa
|animal husbandry|poultry|apicultur|fisheries|dairy farming|cattle|sheep|breed|amino acid|protein|lipid|carbohydrate|nucleotide|biomolecule|vitamin|metabolism"""


def _rx(s):
    return re.compile(r'\b(' + s.replace('\n', '') + r')', re.I)


BRX, ZRX = _rx(BOT), _rx(ZOO)


def subject(text):
    b = len(BRX.findall(text))
    z = len(ZRX.findall(text))
    if b == z:
        return None, b, z
    return ('botany' if b > z else 'zoology'), b, z


def style(stem, opts, has_diag):
    s = stem.lower()
    o = ' '.join(opts.values()).lower()
    if 'assertion' in s and 'reason' in s:
        return 'assertion-reason'
    if re.search(r'statement\s*(i|1)\b', s) or 'two statements' in s:
        return 'statement-based'
    if re.search(r'\bmatch\b|list\s*-?\s*i\b|column\s*-?\s*i\b', s) or re.search(r'\b[a-e]\s*-\s*(i{1,3}|iv|v)\b', o):
        return 'match-the-column'
    if re.search(r'\(a\).*\(b\).*\(c\)', s, re.S) and re.search(r'\((a|b|c|d|e)\)', o):
        return 'multi-statement'
    if has_diag:
        return 'diagram'
    if re.search(r'(correct|incorrect|wrong|true|false|not correct)\s+(statement|option|pair|match)|wrongly matched|correctly matched|mismatched|correct pair|incorrect pair', s):
        return 'statement-based'
    if all(re.fullmatch(r'[\d\.\s:%/×x–-]+(?:\s*(cm|mm|nm|kg|g|million|years|%))?', v.strip()) for v in opts.values()):
        return 'numerical'
    if re.search(r'arrange|sequence|correct order|ascending|descending', s):
        return 'other'
    return 'direct'

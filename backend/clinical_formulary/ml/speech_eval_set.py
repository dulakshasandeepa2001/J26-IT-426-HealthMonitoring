"""Hand-written consultation phrases for evaluating condition detection from speech text.

Five phrasings per condition in English and five in Sinhala (colloquial, with filler words),
plus phrases that must NOT be matched to a condition. Used by evaluate_speech.py and tests.
These are not training data for the model.
"""

CASES = {
    "influenza": {
        "en": [
            "I have had a high fever and a bad cough since yesterday",
            "fever with body aches and chills for two days",
            "my whole body is aching and I have a temperature and cough",
            "sudden fever, headache, sore throat and dry cough",
            "I feel feverish, very tired, and my muscles ache",
        ],
        "si": [
            "ඊයේ ඉඳන් උණ සහ කැස්ස තියෙනවා",
            "මට හොඳටම උණයි, ඇඟ රිදෙනවා",
            "උණ, හිසරදය, කැස්ස තියෙනවා",
            "දවස් දෙකක ඉඳන් උණ සහ ඇඟපත රිදෙනවා, හීතලයි",
            "උගුර රිදෙනවා, කැස්ස, උණත් තියෙනවා",
        ],
    },
    "chickenpox": {
        "en": [
            "itchy blisters all over my body and a mild fever",
            "my child has red spots that turned into fluid-filled blisters",
            "there is an itchy rash with small water blisters on the chest",
            "rash with blisters and itching, it started on the back",
            "I think I have chickenpox, itchy spots everywhere",
        ],
        "si": [
            "ඇඟ පුරා කසන බිබිලි තියෙනවා, පොඩි උණකුත් තියෙනවා",
            "දරුවට වතුර බිබිලි ඇවිල්ලා, හොඳටම කසනවා",
            "පපුවේ කසන කුෂ්ඨ සහ බිබිලි තියෙනවා",
            "මට පැපොල හැදිලා වගේ, බිබිලි කසනවා",
            "ඇඟේ දියර බිබිලි, උණත් තියෙනවා",
        ],
    },
    "measles": {
        "en": [
            "fever for three days, then a rash started on the face and spread to the body",
            "high fever, runny nose, red eyes and a rash all over",
            "rash spreading from the face, cough and fever",
            "my child has fever, cough, red watery eyes and now a red rash",
            "white spots inside the mouth, fever and a rash",
        ],
        "si": [
            "උණ තියෙනවා, මුහුණේ ඉඳන් ඇඟ පුරා කුෂ්ඨ පැතිරෙනවා",
            "උණයි, හෙම්බිරිස්සාව, ඇස් රතු වෙලා, ඇඟේ පලු දාලා",
            "දරුවට සරම්ප වගේ, උණ සහ කුෂ්ඨ තියෙනවා",
            "උණ, කැස්ස, ඇඟ පුරා රතු පලු",
            "කටේ ඇතුළේ සුදු ලප, උණ සහ කුෂ්ඨ",
        ],
    },
    "mumps": {
        "en": [
            "my jaw is swollen near the ear and it hurts to chew",
            "swelling below the ears on both sides with fever",
            "my cheeks are swollen and painful when eating",
            "pain when chewing and a swollen jaw",
            "the child has mumps, swollen cheek and fever",
        ],
        "si": [
            "කම්මුල ඉදිමිලා, හපනකොට රිදෙනවා",
            "කන් දෙක යට ඉදිමිලා, උණත් තියෙනවා",
            "කම්මුල් දෙකම ඉදිමුණා, කන්න අමාරුයි",
            "හක්ක ඉදිමිලා රිදෙනවා",
            "දරුවට කම්මුල්ගාය හැදිලා වගේ",
        ],
    },
    "viral_conjunctivitis": {
        "en": [
            "both my eyes are very red and burning",
            "my eyes are red, watery and itchy",
            "red eye with sticky discharge in the morning",
            "it feels like sand in my eyes and they keep watering",
            "pink eye, my eyes are red and itchy",
        ],
        "si": [
            "මගේ ඇස් දෙය හොඳටම රතු වෙලා දනවා මගේ ඇස් හොඳටම රිදෙනවා",
            "ඇස් රතු වෙලා කඳුළු එනවා",
            "ඇස් කසනවා, රතු පාටයි",
            "උදේට ඇස් වලින් කබ එනවා, ඇස් රතුයි",
            "ඇස් දෙකම රතු වෙලා රිදෙනවා",
        ],
    },
    "viral_gastroenteritis": {
        "en": [
            "diarrhoea since morning and vomiting",
            "I have loose motions and stomach cramps",
            "vomiting several times with nausea and abdominal pain",
            "watery stools, feeling sick and stomach ache",
            "stomach flu, throwing up and diarrhea",
        ],
        "si": [
            "උදේ ඉඳන් බඩ යනවා, වමනෙත් යනවා",
            "පාචනය සහ බඩේ කැක්කුම",
            "ඔක්කාරය සහ වමනය, බඩ රිදෙනවා",
            "දවසට කිහිප වතාවක් බඩ යනවා",
            "වමනය යනවා, බඩේ අමාරුවක්",
        ],
    },
}

# Held-out phrasings written after the patterns were tuned on CASES; never used for tuning.
HELD_OUT = {
    "influenza": {
        "en": ["Since this morning I've been shivering with fever and coughing a lot",
               "temperature of 39 and terrible muscle pain all over",
               "I caught the flu, fever and a sore throat"],
        "si": ["රෑ ඉඳන් උණ, ඇඟේ වේදනාව, කැස්සත් තියෙනවා",
               "හොඳටම උණ, කැස්ස නවතින්නේ නෑ",
               "ෆ්ලූ හැදිලා වගේ, උණයි ඇඟ රිදෙනවා"],
    },
    "chickenpox": {
        "en": ["small itchy bumps filled with water on her face and back",
               "blister-like spots that itch a lot",
               "red itchy rash and fever since yesterday"],
        "si": ["මූණේ සහ පිටේ කසන බිබිලි",
               "ඇඟ පුරා පොඩි වතුර බිබිලි වගේ, කසනවා",
               "කුෂ්ඨ කසනවා, උණ තියෙනවා"],
    },
    "measles": {
        "en": ["the rash began on the face, with high fever and a runny nose",
               "red blotchy rash, fever, cough and red eyes",
               "fever and red eyes followed by a rash on the body"],
        "si": ["උණ, කැස්ස, ඇස් රතු, දැන් ඇඟේ රතු පලු",
               "උණ ආවට පස්සේ මුහුණේ ඉඳන් පලු දානවා",
               "දරුවට අධික උණ සහ ඇඟ පුරා කුෂ්ඨ"],
    },
    "mumps": {
        "en": ["puffy face around the jaw and trouble eating",
               "the side of my face below the ear is swollen",
               "tender swelling of the cheek and difficulty chewing"],
        "si": ["කම්මුලේ ඉදිමුමක්, කන්න බෑ",
               "කන යට පැත්තේ ඉදිමිලා රිදෙනවා",
               "මූණේ හක්ක පැත්ත ඉදිමිලා"],
    },
    "viral_conjunctivitis": {
        "en": ["my eye is pink and gooey",
               "eyes have been watering and itchy since yesterday",
               "red irritated eyes with crust on the lashes"],
        "si": ["ඇස් දෙක රතු පාටයි",
               "ඇස් වලින් වතුර එනවා, කසනවා",
               "උදේට ඇස් ඇලිලා කබ බැඳිලා"],
    },
    "viral_gastroenteritis": {
        "en": ["I keep running to the toilet with loose stools",
               "throwing up since last night and my tummy hurts",
               "nausea and diarrhoea after eating out"],
        "si": ["ඊයේ රෑ ඉඳන් බඩ යනවා",
               "වමනෙ යනවා, බඩේ රිදුමක්",
               "ඔක්කාර වගේ, බඩ ගාලා යනවා"],
    },
}

# Must not be matched to any condition: non-specific, unrelated, or explicitly denied.
NOT_SPECIFIC = [
    "I have a fever",
    "මට උණයි",
    "I have fever and headache",
    "knee pain when walking for months",
    "no rash, no cough, no diarrhoea",
    "කැස්සක් නෑ, උණක් නෑ",
]

#!/usr/bin/env python3
"""Build the Greece show from the local masters' metadata and the choices below.

    .venv/bin/python Web/tools/build_manifest.py
Writes Web/manifest.json and Web/manifest.js (window.GR_TRIP). Every slide keeps
its star rating so the player can derive the Quick show.
"""
from __future__ import annotations
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import timeline  # noqa: E402

WEB = Path(__file__).resolve().parents[1]
SIZES = json.loads((timeline.SOURCE / "master_sizes.json").read_text())
MOTION = json.loads((WEB / "tools/motion_plan.json").read_text())
ROUTE = json.loads((WEB / "tools/route_map.json").read_text())
SOUND = json.loads((WEB / "tools/sound_labels.json").read_text())

# ---------- Story ----------
# Second copies of one photo: the higher-rated (or later-edited) copy plays.
OMIT = set("DSCF9076 DSCF9386 DSCF9386-2 DSCF9412-2 DSCF9453 DSCF9526 DSCF9573-2 DSCF9607-2 DSCF9609-2".split())
OMIT |= {"DSCF9001", "DSCF9003", "DSCF8949", "DSCF8924", "DSCF8848", "DSCF8991", "DSCF9004", "IMG_0794", "IMG_4389", "DSCF8974", "DSCF9008", "DSCF8972", "DSCF9021", "DSCF9026", "IMG_0874"}  # dropped by the owner

# Clips placed by scene (their export lost the capture time): clip -> file it follows.
timeline.VIDEO_AFTER_MANUAL.update({
    "DSCF8779.mp4": "IMG_0598.avif", "DSCF8780.mp4": "DSCF8779.mp4",  # Polis Ensemble, live, back to back
    "IMG_4670.mp4": "IMG_1054.avif",      # the boat in Parga bay, 30 June
    "IMG_4635.mp4": "DSCF9516.avif",      # the toast at dinner, 29 June
    "PC000396.mp4": "DSCF9645.avif",      # into the sea caves, 1 July
    "PC000399.mp4": "IMG_4750.avif",      # the turquoise cove
    "PC000401.mp4": "IMG_4766.avif",      # the ride back
    # The taverna's live block, after the beat-cut dancing photos.
    "DSCF9715.mp4": "IMG_1444.avif", "IMG_1402.mp4": "DSCF9715.mp4", "IMG_1406.mp4": "IMG_1402.mp4", "IMG_4846.mp4": "IMG_1406.mp4",
    "IMG_4849.mp4": "IMG_4846.mp4", "IMG_4850.mp4": "IMG_4849.mp4", "IMG_1451.mp4": "IMG_4850.mp4",
    "IMG_1463.mp4": "IMG_1451.mp4", "IMG_4851.mp4": "IMG_1463.mp4",
})
# Small moves within one place: (stem, goes before). Parga's 1-2 July photos join
# the rest of Parga, so the Sivota boat day is one unbroken chapter.
MOVE_BEFORE = [
    *[(s, "IMG_4649") for s in ("IMG_1200", "IMG_4786", "IMG_4789", "IMG_4791", "IMG_1218")],
    ("IMG_4396", "IMG_0593"), ("IMG_0602", "IMG_0593"),  # the poster and the walk, before the concert
    ("IMG_1239", "IMG_1070"), ("DSCF9653", "IMG_1070"),
    ("IMG_4768", "DSCF9567"), ("IMG_cheesecake", "DSCF9567"), ("IMG_4773", "DSCF9604"),
    ("IMG_0691", "IMG_4406"), ("DSCF9704", "DSCF9712"), ("DSCF9706", "DSCF9712"),
]
CHAPTERS = [  # first stem, title, Greek, line, map
    ("IMG_4391", "Athens", "Αθήνα", "Old stones, warm nights", None),
    ("IMG_0705", "Meteora", "Μετέωρα", "Monasteries between earth and sky", "leg2"),
    ("DSCF9332", "Metsovo & Ioannina", "Μέτσοβο & Ιωάννινα", "Over the Pindus mountains", "leg3"),
    ("IMG_4591", "Parga", "Πάργα", "The whole family by the sea", "leg4"),
    ("IMG_4715", "Sivota", "Σύβοτα", "A day on the boat", "leg5"),
    ("IMG_4797", "Preveza & Lefkada", "Πρέβεζα & Λευκάδα", "Ouzo, wind and one last dance", "leg6"),
]
PAIRS = [
    ("IMG_0595", "IMG_0598"), ("IMG_4396", "IMG_0602"), ("IMG_0671", "IMG_0691"),
    ("IMG_0713", "IMG_0715"), ("IMG_0727", "IMG_0743"), ("IMG_0755", "IMG_0757"), ("DSCF8957", "DSCF8960"),
    ("IMG_0768", "DSCF8964"), ("IMG_0778", "DSCF8987"), ("DSCF9017", "DSCF9018"), ("IMG_0808", "IMG_0809"),
    ("IMG_0822", "IMG_0863"), ("IMG_0871", "IMG_0872"), ("IMG_4550", "IMG_4551"), ("IMG_4553", "DSCF9342"),
    ("IMG_0906", "IMG_0919"), ("IMG_1029", "IMG_1031"), ("IMG_4683", "IMG_4684"), ("IMG_1074", "IMG_1075"),
    ("IMG_1153", "IMG_1170"), ("IMG_1242", "IMG_1246"), ("IMG_4829", "IMG_4833"), ("IMG_1347", "IMG_1348"),
    ("DSCF9697", "DSCF9698"), ("IMG_1450", "IMG_1464"),
]
CAPTIONS = {
    "IMG_4391": "Hadrian's Library, first evening",
    "DSCF8766": "The Gate of Athena Archegetis, Roman Agora",
    "IMG_4396": "Aviv found this show on the spot. Kudos! 👏",
    "IMG_0593": "Polis Ensemble under the stars — you are listening to them now",
    "DSCF8810": "The Odeon of Herodes Atticus, still in use after 1,800 years",
    "DSCF8820": "On top of the Acropolis",
    "DSCF8827": "The Parthenon",
    "DSCF8829": "Athens, with Mount Lycabettus",
    "IMG_0671": "The same cat, the next morning. Busy life.",
    "IMG_4406": "Blame Priapus, god of fertility. Hera cursed him with permanent… enthusiasm.",
    "IMG_4413": "The taverna steps of Mnisikleous Street, Plaka",
    "DSCF8918": "Metéora — “suspended in the air”",
    "IMG_0727": "Holy Trinity Monastery — a Bond villain's hideout in “For Your Eyes Only”",
    "IMG_0753": "St Stephen's, home to a community of nuns",
    "DSCF8961": "The gardens of St Stephen's",
    "DSCF8970": "A little monastery tucked into a cave",
    "DSCF8975": "Hermits lived up there. Bits of their old ladders still hang on.",
    "IMG_0768": "The Byzantine church of the Dormition, Kalambaka",
    "IMG_4492": "My brother's Triumph T100, on its cross-Europe trip",
    "DSCF9149": "Kalambaka, the town below the rocks",
    "DSCF9162": "My ouzo brother :-)",
    "IMG_0818": "The restaurant chef, a big advocate for Israel",
    "IMG_0808": "The Natural History Museum. Dress code: leopard",
    "DSCF9334": "Agia Paraskevi, Metsovo",
    "DSCF9362": "Through the castle walls, Ioannina",
    "DSCF9134": "Come together, right now, over souvlaki",
    "DSCF9368": "In “The Count of Monte Cristo”, Ali Pasha of Ioannina is betrayed and killed on this lake. His daughter Haydée helps the Count take revenge.",
    "IMG_4585": "The lake at Ioannina",
    "IMG_0920": "Avi has arrived 🍺",
    "DSCF9407": "Moonrise over Valtos Beach",
    "DSCF9450": "“No parking.” The cat is not a motorbike.",
    "IMG_4643": "Avi and Avi",
    "IMG_1070": "From the castle above Parga",
    "IMG_4734": "Papanikolis Cave, Sivota. They say a WWII submarine once hid in here.",
    "DSCF9685": "Ouzo, by the barrel",
    "IMG_1317": "The castle of Agia Mavra, Lefkada",
    "IMG_1332": "Kites over Agios Ioannis, Lefkada",
    "IMG_4838": "A visitor in Preveza harbour 🐢",
}
# A banner that glides across the picture: (text, seconds the slide stays up).
FLYERS = {"IMG_4391": ("The young Maish family landed a week early to test the waters. Mostly the ouzo.", 11)}
# A big celebration over the picture: flags, fireworks, dancing letters.
FIESTAS = {"IMG_0906": ({"kicker": "Καλώς ήρθατε!", "title": "Welcome, Big Family!", "line": "The whole mishpacha is here. Let the party begin!"}, 11),
           "DSCF9507": ({"look": "party", "kicker": "Χρόνια πολλά, Avi!", "title": "The Big 80th Dinner Party", "line": "Raise your glasses. Tonight is all about him!"}, 11)}
# One huge line across the picture: (text, look, seconds the slide stays up).
BIG_TITLES = {"IMG_0926": ("The Sultan!", "sultan", 6), "DSCF9375": ("The suite we all LOVED!", "love", 5.5), "IMG_4762": ("My love", "kiss", 6),
              "DSCF9712": ("פירקנו את המקום", "rumble", 5)}
# A fairy-tale joke in cartoon letters: (lines on top, lines below, seconds the slide stays up).
# Big Hebrew line over a pair, slammed in one word at a time.
SHRIMPS = {"IMG_4683": ("באנו, ראינו, חיסלנו!", 7)}
MIRRORS = {"IMG_4617": (["Mirror, mirror", "on the wall,"], ["is there anyone", "more beautiful than me", "in all of Greece?"], 9)}
# Captions short enough to read in the normal time (the owner found them too long).
NO_EXTRA_TIME = {"DSCF9685"}
# Seconds taken off at the owner's request.
SHORTER = {"IMG_0753": 1, "IMG_0755": 1, "DSCF8956": 1, "DSCF8957": 1,
           "DSCF9086": 1, "DSCF9090": 1, "DSCF9091": 1, "DSCF9092": 1, "DSCF9098": 1, "DSCF9102": 1, "DSCF9106": 1, "IMG_0822": 1.5, "DSCF9279": 1}
# Long, melting dissolves: one evening flowing into the next.
MELT = set("""DSCF9019 DSCF9023 DSCF9073 DSCF9076-2
DSCF9175 DSCF9188 DSCF9189 DSCF9190 DSCF9191 DSCF9232 DSCF9322 IMG_0885 DSCF9323 DSCF9324
DSCF9403 DSCF9407 DSCF9408 DSCF9409 DSCF9604 DSCF9606 DSCF9607 DSCF9609 DSCF9614 DSCF9633 IMG_1087""".split())
# Dancing photos cut on the beat of the song that is playing (seconds, rounded to a beat).
ON_BEAT = {s: 1.75 for s in "IMG_1407 IMG_1423 IMG_1428 IMG_1436 IMG_1437 IMG_1439 IMG_1440 IMG_1444".split()}
# Near-identical portraits the owner wants quick (seconds each).
FAST = {s: 1.5 for s in ("DSCF8989", "DSCF8992", "DSCF8994")}
QUICK_TOO = set("""IMG_4762 DSCF8975 DSCF8779 DSCF9715 IMG_4635 IMG_4838 IMG_0818 IMG_4716 IMG_1402 IMG_4849 IMG_4851 PC000399 IMG_4698 DSCF9704
IMG_1407 IMG_1423 IMG_1428 IMG_1436 IMG_1437 IMG_1439 IMG_1440 IMG_1444 IMG_1448 DSCF9567 IMG_1332 IMG_1317
DSCF8766 DSCF9334 IMG_4551 IMG_4595 IMG_4591""".split())
SIDE_ART_VERTICALS = 3

# ---------- Clips' own sound ----------
LIVE = set("DSCF8779 DSCF8780 DSCF9715 IMG_1402 IMG_1406 IMG_1451 IMG_1463 IMG_4846 IMG_4849 IMG_4850 IMG_4851".split())  # the band leads
MUSIC_LEVEL = {**{s: 0.0 for s in LIVE}, "IMG_4635": 0.12, "DSCF9100": 0.33}  # the toast; church bells
SOUND_LEADS = LIVE | {"IMG_4635", "DSCF9100"}
CLIP_VOLUME = {"IMG_1388": 0.15}  # another song is playing in the room
TALK_MUSIC, TALK_SHARE, NOISE_SHARE, ROAR_VOLUME = 0.33, 0.35, 0.5, 0.1
ROAR = {"wind", "wind_noise_microphone", "ocean", "sea_waves"}
NOISE = ROAR | {"water", "rain", "raindrop", "motorboat_speedboat", "boat_water_vehicle"}

# ---------- Opening, tribute, credits ----------
OPENING, OPENING_BACK = "IMG_4643", "IMG_0920"  # the owner's picks: Avi with his pencil portrait, then the toast
TRIBUTE = ["IMG_0920", "DSCF9567", "IMG_4643", "DSCF9513", "DSCF9712", "DSCF9698"]
TRIBUTE_HOLD, TRIBUTE_END = 3.7, 8.0
CREDITS = [("Guest of honour", ["Avi Maish, 80"]), ("With", ["The whole family"])]

# ---------- Music: "at" is the slide where the song takes over ----------
MUSIC = [
    # One instrument alone by moonlight; the full ensemble enters at 24.5 s = 10 s into the opening.
    {"file": "POLIS Ensemble - The Dance of Vartan & The Voyage (Manos Hadjidakis)", "yt": "134tCC5N6yw", "clip": (14.5, 175.7), "title": "The Dance of Vartan", "artist": "POLIS Ensemble", "at": "opening", "name": "vartan"},
    {"file": "POLIS Ensemble - The Dance of Vartan & The Voyage (Manos Hadjidakis)", "yt": "134tCC5N6yw", "clip": (176.9, 305), "fadeIn": 1, "title": "The Voyage (Manos Hadjidakis)", "artist": "POLIS Ensemble", "at": "DSCF8777", "name": "voyage"},
    # "How sweet to be loved" (the owner's favourite) opens Meteora at the owner's request, nearly whole.
    {"file": "Haris Alexiou - Ti Glyko Na S'Agapoun (Remastered 2004) - Official Audio Release", "yt": "", "clip": (0.2, 144.6), "title": "Ti glyko na s'agapoun", "artist": "Haris Alexiou", "at": "leg-2", "name": "ti-glyko"},
    # From the first verse; the village, the first sunset, the scooters.
    {"file": "Nikos Vertis - An Eisai Ena Asteri (Official Videoclip)", "yt": "6Ye0NOn7nrI", "clip": (56, 284), "title": "An eisai ena asteri", "artist": "Nikos Vertis", "at": "DSCF9000", "name": "asteri"},
    # "Evening falls": the second, long Meteora sunset.
    {"file": "Stelios Kazantzidis - Vradiazei (Official Video Clip)", "yt": "", "clip": (17.3, 206), "fadeIn": 1, "title": "Vradiazei", "artist": "Stelios Kazantzidis", "at": "IMG_0822", "name": "vradiazei"},
    {"file": "Giorgos Dalaras - Mi Mou Thimonis Matia Mou (Remastered 2005)", "yt": "Ccy8w291aWA", "clip": (35, 277), "fadeIn": 0.5, "title": "Mi mou thymoneis matia mou", "artist": "George Dalaras", "at": "leg-3", "name": "matia-mou"},
    # The family arrives.
    {"file": "Haris Alexiou - Teli Teli Teli (Tribute to Manos Loizos)", "yt": "", "clip": (5.6, 176), "title": "Teli teli teli", "artist": "Haris Alexiou", "at": "leg-4", "name": "teli"},
    # Dinner, the toast, Parga by night.
    {"file": "Giorgos Dalaras & Choir - Fragosyriani", "yt": "SdWC2Zi-Brg", "clip": (46.9, 247.2), "title": "Fragosyriani", "artist": "Giorgos Dalaras & choir", "at": "DSCF9480", "name": "fragosyriani"},
    # The owner's own replacement recording; its first 13 s are almost silent, so it joins as the intro swells.
    {"file": "Einayim Sheli", "yt": "", "clip": (13, 319), "title": "Einayim Sheli", "artist": "Yehuda Poliker", "at": "leg-5", "name": "einayim-sheli-2"},
    {"file": "Giorgos Dalaras - S'Agapo", "yt": "Pekn_PQ6Ikg", "clip": (72.4, 314), "title": "S'Agapo", "artist": "Giorgos Dalaras", "at": "IMG_1448", "name": "sagapo"},
]


def share(stem, test):
    windows = SOUND.get(stem, [])
    return sum(map(test, windows)) / len(windows) if windows else 0.0


def main() -> None:
    order = [x for x in timeline.ordered(timeline.load()) if x["stem"] not in OMIT]
    for stem, before in MOVE_BEFORE:
        x = next(x for x in order if x["stem"] == stem)
        order.remove(x); order.insert(next(i for i, y in enumerate(order) if y["stem"] == before), x)
    by = {x["stem"]: x for x in order}
    named = [c[0] for c in CHAPTERS] + list(CAPTIONS) + [s for p in PAIRS for s in p] + list(MELT) + list(ON_BEAT) + list(FAST) + TRIBUTE
    if missing := sorted({s for s in named if s not in by}):
        raise SystemExit(f"Editorial stems not in the show: {missing}")
    for x in order:
        x["w"], x["h"] = SIZES[x["stem"]] if x["kind"] == "photo" else (x["ImageWidth"], x["ImageHeight"])

    def media(x):
        stem = x["stem"]
        e = {"id": stem, "rating": max(3, x["rating"]) if stem in QUICK_TOO else x["rating"], "w": x["w"], "h": x["h"],
             "thumb": f"assets/thumbs/{stem}.jpg", "date": x["date"][:10].replace(":", "-"), "keywords": x["keywords"]}
        if x["kind"] == "photo": e["src"] = f"assets/photos/{stem}.jpg"
        else: e |= {"src": f"assets/video/{stem}.mp4", "poster": f"assets/posters/{stem}.jpg"}
        return e

    groups = {"talking (clip 100%, music 33%)": [], "live music / toast (clip leads)": [], "wind or waves (clip 10%)": [], "background (clip 30%)": []}
    def video(x):
        stem = x["stem"]; s = {**media(x), "kind": "video", "duration": round(float(x["Duration"]), 2)}  # never trimmed
        talk = share(stem, lambda w: w["c"].get("speech", 0) > .5)
        noise = share(stem, lambda w: any(w["c"].get(k, 0) > .5 for k in NOISE))
        roar = share(stem, lambda w: any(w["c"].get(k, 0) > .5 for k in ROAR))
        if stem in SOUND_LEADS: s |= {"soundLeads": True, "musicLevel": MUSIC_LEVEL[stem]}; g = 1
        elif stem in CLIP_VOLUME: s["clipVolume"] = CLIP_VOLUME[stem]; g = 3
        elif talk >= TALK_SHARE and noise < NOISE_SHARE: s |= {"soundLeads": True, "musicLevel": TALK_MUSIC}; g = 0
        elif roar >= .5 or noise >= .5: s["clipVolume"] = ROAR_VOLUME; g = 2
        else: g = 3
        groups[list(groups)[g]].append(stem)
        return s

    def hold(rating, w, h):
        base = 5.5 if rating >= 5 else 4.5 if rating >= 4 else 3.2 if rating >= 3 else 2.8
        return max(base, 6.0) if w / h >= 2.15 else base

    slides = [
        {"id": "opening", "kind": "opening", "duration": 20.5, "rating": 5, "chapter": 0, "date": "", "src": f"assets/photos/{OPENING}.jpg", "back": f"assets/photos/{OPENING_BACK}.jpg",
         "w": SIZES[OPENING][0], "h": SIZES[OPENING][1]},
        {"id": "route-map", "kind": "map", "map": "overview", "duration": 8.5, "rating": 5, "chapter": 0, "date": ""},
    ]
    chapters = [{"title": "The Route", "greek": "", "subtitle": "Athens to the Ionian Sea", "number": 0, "index": 0}]
    first = dict(PAIRS); second = {b for _, b in PAIRS}; starts = {c[0]: c for c in CHAPTERS}
    number, stamp = 0, None
    for x in order:
        stem = x["stem"]
        if stem in starts:
            _, title, greek, line, leg = starts[stem]; number += 1
            chapters.append({"title": title, "greek": greek, "subtitle": line, "number": number, "index": len(slides)})
            stamp = {"title": title, "greek": greek, "subtitle": line, "number": number}
            if leg:
                slides.append({"id": f"leg-{number}", "kind": "map", "map": leg, "duration": 5.5 if number != 2 else 6, "rating": 5,
                               "chapter": number, "date": x["date"][:10].replace(":", "-"), "stamp": stamp, **({"stampRight": True} if leg == "leg4" else {})}); stamp = None
        if stem in second: continue
        if stem in first:
            a, b = media(x), media(by[first[stem]])
            assert a["h"] > a["w"] and b["h"] > b["w"], stem
            s = {"id": f"pair-{stem}", "kind": "pair", "items": [a, b], "rating": max(a["rating"], b["rating"]), "date": a["date"], "duration": 5.0}
        elif x["kind"] == "video": s = video(x)
        else:
            s = {**media(x), "kind": "photo", "motion": MOTION.get(stem)}
            s["duration"] = hold(s["rating"], x["w"], x["h"])
        s["chapter"] = number
        if stem in CAPTIONS:
            s["caption"] = CAPTIONS[stem]
            if s["kind"] != "video" and stem not in NO_EXTRA_TIME: s["duration"] += 2.0
        if stamp: s["stamp"] = stamp; s["duration"] = max(s["duration"], 5.5); stamp = None
        if stem == "DSCF9368": s["duration"] = 8  # a long line to read
        if stem in FLYERS: s["flyer"], s["duration"] = FLYERS[stem]
        if stem in BIG_TITLES: text, look, s["duration"] = BIG_TITLES[stem]; s["bigTitle"] = {"text": text, "look": look}
        if stem in SHRIMPS: punch, s["duration"] = SHRIMPS[stem]; s["shrimp"] = {"punch": punch}
        if stem in MIRRORS: top, below, s["duration"] = MIRRORS[stem]; s["mirror"] = {"top": top, "below": below}
        if stem in FIESTAS: s["fiesta"], s["duration"] = FIESTAS[stem]
        if stem in MELT: s["melt"] = True
        if stem in ON_BEAT: s |= {"duration": ON_BEAT[stem], "onBeat": True, "motion": {"mode": "hold"}}
        if stem in FAST: s |= {"duration": FAST[stem], "motion": {"mode": "hold"}}
        s["duration"] = round(s["duration"] - SHORTER.get(stem, 0), 2)
        slides.append(s)
    slides += [
        {"id": "tribute", "kind": "tribute", "duration": round(TRIBUTE_HOLD * len(TRIBUTE) + TRIBUTE_END, 1), "hold": TRIBUTE_HOLD, "rating": 5, "chapter": number,
         "date": "", "photos": [{"src": f"assets/tribute/{s}.jpg", "w": by[s]["w"], "h": by[s]["h"]} for s in TRIBUTE]},
        {"id": "credits", "kind": "credits", "duration": 11, "rating": 5, "chapter": number, "date": ""},
        {"id": "closing", "kind": "closing", "duration": 9, "rating": 5, "chapter": number, "date": ""},
    ]
    for s in [s for s in slides if s["kind"] == "photo" and s["w"] / s["h"] < 1][:SIDE_ART_VERTICALS]: s["sideArt"] = True

    ids = [s["id"] for s in slides]; music, cues = [], []
    for track, m in enumerate(MUSIC):
        a, b = m["clip"]
        beats = [round(t - a, 3) for t in json.loads((timeline.SOURCE / f"music/{m['file']}.beats.json").read_text()) if a <= t < b] if "Einayim" in m["file"] else None
        music.append({"file": f"assets/music/{m['name']}.m4a", "title": m["title"], "artist": m["artist"], 
                      "local": m["file"], "clip": [a, b], "startAt": 0, "maxPlay": round(b - a, 2), "fadeIn": m.get("fadeIn", 0), **({"beats": beats} if beats else {})})
        i = next(i for i, s in enumerate(ids) if s in (m["at"], f"pair-{m['at']}"))
        cues.append({"track": track, "index": i, "anchorId": ids[i], "fadeFrames": 2})
    data = {"title": "Greece · Avi at 80", "slides": slides, "chapters": chapters, "credits": CREDITS, "music": music, "musicCues": cues, "route": ROUTE, "tickers": []}
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (WEB / "manifest.json").write_text(text); (WEB / "manifest.js").write_text("window.GR_TRIP = " + text + ";\n")
    n = sum(s["kind"] == "photo" for s in slides) + 2 * sum(s["kind"] == "pair" for s in slides)
    vids = [s for s in slides if s["kind"] == "video"]
    print(f"{len(slides)} slides, {n} photos, {len(vids)} clips ({sum(s['duration'] for s in vids):.0f} s), {sum(s['duration'] for s in slides)/60:.1f} min")
    for c in chapters: print(f"  {c['number']} {c['title']:20} {sum(s['duration'] for s in slides if s['chapter']==c['number']):.0f} s from slide {c['index']+1}")
    for k, v in groups.items(): print(f"  {k}: {', '.join(v)}")


if __name__ == "__main__":
    main()

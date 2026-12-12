# Offline helper (not part of the site or of npm): AI outlines for the paint masks with SAM 2.1 small
# (Meta, Apache-2.0, https://huggingface.co/facebook/sam2.1-hiera-small). For every photo in
# assets-src/paint/masks.json whose entry has "outline": "sam", it writes
#   assets-src/paint/sam/<car>__<photo>__car.png    the car: one box prompt from the bounds of the "include" outline
#   assets-src/paint/sam/<car>__<photo>__parts.png  glass, wheels, lights, plates: one point prompt at the centre of
#                                                  each "exclude" outline, kept within 40 px of that outline
# (0/255 greyscale). scripts/build-paint-masks.mjs then uses car minus parts instead of the hand outline.
# The model is not shipped: it runs once here, on the GPU when there is one.
#   python scripts/sam-paint-outlines.py <model folder> [cuda|cpu]
# Needs torch, transformers (>= 4.56, Sam2Model), Pillow and numpy.
import json, os, sys, time
import numpy as np, torch
from PIL import Image
from transformers import Sam2Model, Sam2Processor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL = sys.argv[1]
dev = sys.argv[2] if len(sys.argv) > 2 else "cuda"
if dev == "cuda" and not torch.cuda.is_available():
    print("no GPU, running on the CPU"); dev = "cpu"
out = os.path.join(ROOT, "assets-src", "paint", "sam")
os.makedirs(out, exist_ok=True)
spec = json.load(open(os.path.join(ROOT, "assets-src", "paint", "masks.json"), encoding="utf8"))

model = Sam2Model.from_pretrained(MODEL).to(dev).eval()
proc = Sam2Processor.from_pretrained(MODEL)
print("device", torch.cuda.get_device_name(0) if dev == "cuda" else "cpu")

@torch.no_grad()
def seg(img, emb, box=None, pts=None, labels=None, multimask=False):
    kw = {}
    if box is not None: kw["input_boxes"] = [[box]]
    if pts is not None: kw["input_points"] = [[pts]]; kw["input_labels"] = [[labels]]
    inputs = proc(images=img, return_tensors="pt", **kw).to(dev)
    outs = model(image_embeddings=emb, input_points=inputs.get("input_points"), input_labels=inputs.get("input_labels"),
                 input_boxes=inputs.get("input_boxes"), multimask_output=multimask)
    masks = proc.post_process_masks(outs.pred_masks.cpu(), inputs["original_sizes"])[0][0]  # (k, H, W)
    return masks.numpy() > 0, outs.iou_scores.cpu().numpy()[0][0]

for car, photos in spec.items():
    for name, m in photos.items():
        if m.get("outline") != "sam": continue
        t = time.time()
        img = Image.open(os.path.join(ROOT, "client", "public", "photos", car, f"{name}.webp")).convert("RGB")
        W, H = img.size
        with torch.no_grad():
            emb = model.get_image_embeddings(proc(images=img, return_tensors="pt").to(dev)["pixel_values"])
        inc = np.concatenate([np.array(p) for p in m["include"]])
        carm = seg(img, emb, box=[float(inc[:, 0].min()), float(inc[:, 1].min()), float(inc[:, 0].max()), float(inc[:, 1].max())])[0][0]
        parts = np.zeros((H, W), bool)
        for poly in m.get("exclude", []):
            pp = np.array(poly, dtype=float)
            ms, scores = seg(img, emb, pts=[[float(v) for v in pp.mean(0)]], labels=[1], multimask=True)
            for k in np.argsort(-scores):  # the best-scoring proposal that is a part, not the whole car
                if 0 < ms[k].sum() < 0.25 * carm.sum():
                    x0, y0 = pp.min(0) - 40; x1, y1 = pp.max(0) + 40
                    bound = np.zeros((H, W), bool); bound[max(0, int(y0)):int(y1), max(0, int(x0)):int(x1)] = True
                    parts |= ms[k] & bound
                    break
        for nm, arr in (("car", carm), ("parts", parts)):
            Image.fromarray((arr * 255).astype(np.uint8)).save(os.path.join(out, f"{car}__{name}__{nm}.png"))
        print(f"{car}/{name}: {time.time() - t:.2f} s")

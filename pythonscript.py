import json, os, numpy as np

json_path = "WLASL_parsed_data.json/WLASL_parsed_data.json" if os.path.isdir("WLASL_parsed_data.json") else "WLASL_parsed_data.json"
npz_path = "landmarks_V2.npz/landmarks_V2.npz" if os.path.isdir("landmarks_V2.npz") else "landmarks_V2.npz"

with open(json_path) as f:
    meta = json.load(f)
print("JSON count:", len(meta), "Sample:", meta[0])

npz = np.load(npz_path, allow_pickle=True)
keys = list(npz.keys())
print("NPZ keys (first 5):", keys[:5], "Total keys:", len(keys))
print("First array shape:", np.array(npz[keys[0]]).shape)
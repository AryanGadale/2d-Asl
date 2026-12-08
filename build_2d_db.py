import json
import os
import sqlite3
import numpy as np

JSON_PATH = "WLASL_parsed_data.json/WLASL_parsed_data.json" if os.path.isdir("WLASL_parsed_data.json") else "WLASL_parsed_data.json"
NPZ_PATH = "landmarks_V2.npz/landmarks_V2.npz" if os.path.isdir("landmarks_V2.npz") else "landmarks_V2.npz"
DB_PATH = "signs_2d.db"

# Exact 132 face indices from MuteMotion V2 (indices 48..179)
FILTERED_FACE = [
    0, 4, 7, 8, 10, 13, 14, 17, 21, 33, 37, 39, 40, 46, 52, 53, 54, 55, 58, 61, 63, 65, 66, 67, 70, 78,
    80, 81, 82, 84, 87, 88, 91, 93, 95, 103, 105, 107, 109, 127, 132, 133, 136, 144, 145, 146, 148, 149,
    150, 152, 153, 154, 155, 157, 158, 159, 160, 161, 162, 163, 172, 173, 176, 178, 181, 185, 191, 234,
    246, 249, 251, 263, 267, 269, 270, 276, 282, 283, 284, 285, 288, 291, 293, 295, 296, 297, 300, 308,
    310, 311, 312, 314, 317, 318, 321, 323, 324, 332, 334, 336, 338, 356, 361, 362, 365, 373, 374, 375,
    377, 378, 379, 380, 381, 382, 384, 385, 386, 387, 388, 389, 390, 397, 398, 400, 402, 405, 409, 415,
    454, 466, 468, 473
]
FACE_MAP = {lm: 48 + idx for idx, lm in enumerate(FILTERED_FACE)}

# 10 key face landmarks for expressive 2D avatar head
FACE_KEYS = [
    FACE_MAP[10],   # 0: forehead
    FACE_MAP[152],  # 1: chin
    FACE_MAP[234],  # 2: left cheek
    FACE_MAP[454],  # 3: right cheek
    FACE_MAP[468],  # 4: left eye
    FACE_MAP[473],  # 5: right eye
    FACE_MAP[105],  # 6: left brow
    FACE_MAP[334],  # 7: right brow
    FACE_MAP[13],   # 8: upper lip
    FACE_MAP[14],   # 9: lower lip
]

# Keep 58 clean 2D points per frame: 21 RH + 21 LH + 6 Pose + 10 Face
KEEP_IDX = list(range(0, 48)) + FACE_KEYS


def is_valid_pt(xy):
    return (np.abs(xy[..., 0]) + np.abs(xy[..., 1])) > 1e-4


def score_clip(arr):
    """Higher score = cleaner shoulders, better hand visibility, good length."""
    T = arr.shape[0]
    if T < 8:
        return -1.0
    xy = arr[:, :, :2]
    sh_ok = is_valid_pt(xy[:, 42]) & is_valid_pt(xy[:, 43])
    sh_ratio = float(np.mean(sh_ok))
    if sh_ratio < 0.6:
        return -1.0

    rh_ok = np.mean(is_valid_pt(xy[:, 0:21]), axis=1) > 0.5
    lh_ok = np.mean(is_valid_pt(xy[:, 21:42]), axis=1) > 0.5
    any_hand_ratio = float(np.mean(rh_ok | lh_ok))
    both_hand_ratio = float(np.mean(rh_ok & lh_ok))

    # Prefer natural clip lengths (20..80 frames)
    len_bonus = 1.0 if 18 <= T <= 85 else 0.7
    return (sh_ratio * 2.0 + any_hand_ratio * 3.0 + both_hand_ratio * 0.5) * len_bonus


def interpolate_group(pts_xy):
    """Fix (0,0) dropouts inside a landmark group (T, N, 2) via linear interpolation."""
    T, N, _ = pts_xy.shape
    out = pts_xy.copy()
    valid_frames = np.mean(is_valid_pt(out), axis=1) > 0.5
    valid_idx = np.where(valid_frames)[0]

    if len(valid_idx) == 0:
        return out, valid_frames  # Group never visible in this clip

    # Only fill internal gaps up to 6 frames; keep long absences marked invalid
    for i in range(len(valid_idx) - 1):
        a, b = valid_idx[i], valid_idx[i + 1]
        gap = b - a
        if 1 < gap <= 6:
            for t in range(a + 1, b):
                alpha = (t - a) / gap
                out[t] = (1 - alpha) * out[a] + alpha * out[b]
                valid_frames[t] = True

    return out, valid_frames


def smooth_valid(pts_xy, valid_mask):
    """Light 3-frame smoothing [0.25, 0.5, 0.25] only across valid neighbors."""
    T = pts_xy.shape[0]
    out = pts_xy.copy()
    for t in range(1, T - 1):
        if valid_mask[t - 1] and valid_mask[t] and valid_mask[t + 1]:
            out[t] = 0.25 * pts_xy[t - 1] + 0.5 * pts_xy[t] + 0.25 * pts_xy[t + 1]
    return out


def process_clip(arr):
    xy = arr[:, KEEP_IDX, :2].astype(np.float32)  # (T, 58, 2)
    T = xy.shape[0]

    # Separate groups
    rh, rh_v = interpolate_group(xy[:, 0:21])
    lh, lh_v = interpolate_group(xy[:, 21:42])
    pose, pose_v = interpolate_group(xy[:, 42:48])
    face, face_v = interpolate_group(xy[:, 48:58])

    # Forward/backward fill pose & face so torso/head never vanish
    for grp, mask in [(pose, pose_v), (face, face_v)]:
        idx = np.where(mask)[0]
        if len(idx) > 0:
            for t in range(idx[0]):
                grp[t] = grp[idx[0]]
                mask[t] = True
            for t in range(idx[-1] + 1, T):
                grp[t] = grp[idx[-1]]
                mask[t] = True
            # Fill any remaining big gaps linearly
            idx = np.where(mask)[0]
            for i in range(len(idx) - 1):
                a, b = idx[i], idx[i + 1]
                if b - a > 1:
                    for t in range(a + 1, b):
                        alpha = (t - a) / (b - a)
                        grp[t] = (1 - alpha) * grp[a] + alpha * grp[b]
                        mask[t] = True

    # Smooth all groups
    rh = smooth_valid(rh, rh_v)
    lh = smooth_valid(lh, lh_v)
    pose = smooth_valid(pose, pose_v)
    face = smooth_valid(face, face_v)

    # Normalize to consistent avatar shoulder center (0.5, 0.56) & width (0.28)
    l_sh = pose[:, 0]  # MediaPipe 11
    r_sh = pose[:, 1]  # MediaPipe 12
    mid_sh = np.median((l_sh + r_sh) / 2.0, axis=0)
    sh_width = float(np.median(np.linalg.norm(l_sh - r_sh, axis=1)))
    if sh_width < 0.05:
        sh_width = 0.25

    scale = 0.28 / sh_width
    target_mid = np.array([0.5, 0.58], dtype=np.float32)

    def norm(pts, mask):
        out = (pts - mid_sh) * scale + target_mid
        out[~mask] = 0.0
        return out

    rh = norm(rh, rh_v)
    lh = norm(lh, lh_v)
    pose = norm(pose, pose_v)
    face = norm(face, face_v)

    # Trim dead frames at start/end where neither hand is visible
    active = np.where(rh_v | lh_v)[0]
    if len(active) >= 6:
        s = max(0, active[0] - 2)
        e = min(T, active[-1] + 3)
        rh, lh, pose, face = rh[s:e], lh[s:e], pose[s:e], face[s:e]
        rh_v, lh_v = rh_v[s:e], lh_v[s:e]

    # Downsample very long clips (>65 frames) slightly for snappy playback
    step = 2 if len(pose) > 65 else 1
    combined = np.concatenate([rh, lh, pose, face], axis=1)[::step]
    rh_v = rh_v[::step]
    lh_v = lh_v[::step]

    # Round to 4 decimals to keep SQLite compact and fast
    frames_rounded = np.round(combined, 4).tolist()
    return {
        "fps": 24,
        "frames": frames_rounded,
        "rh_valid": [bool(x) for x in rh_v],
        "lh_valid": [bool(x) for x in lh_v],
    }


def main():
    print("Loading metadata and landmarks_V2.npz (takes ~10 seconds)...")
    with open(JSON_PATH, "r", encoding="utf-8") as f:
        meta = json.load(f)
    npz = np.load(NPZ_PATH, allow_pickle=True)

    # Group clip indices by gloss
    by_gloss = {}
    for idx, entry in enumerate(meta):
        key = str(idx)
        if key not in npz:
            continue
        gloss = entry["gloss"].strip().lower().replace(" ", "_")
        by_gloss.setdefault(gloss, []).append(key)

    print(f"Found {len(by_gloss)} unique ASL words. Selecting best clip per word...")

    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("CREATE TABLE signs (word TEXT PRIMARY KEY, frames_count INTEGER, data TEXT)")

    saved = 0
    for gloss, keys in sorted(by_gloss.items()):
        best_score = -1.0
        best_arr = None
        for k in keys:
            arr = npz[k]
            sc = score_clip(arr)
            if sc > best_score:
                best_score = sc
                best_arr = arr

        if best_arr is not None:
            clip_json = process_clip(best_arr)
            cur.execute(
                "INSERT INTO signs (word, frames_count, data) VALUES (?, ?, ?)",
                (gloss, len(clip_json["frames"]), json.dumps(clip_json, separators=(",", ":")))
            )
            saved += 1
            if saved % 250 == 0:
                print(f"  Processed {saved} words...")

    conn.commit()
    conn.close()
    size_mb = os.path.getsize(DB_PATH) / (1024 * 1024)
    print(f"DONE! Saved {saved} clean 2D ASL words into '{DB_PATH}' ({size_mb:.1f} MB).")


if __name__ == "__main__":
    main()
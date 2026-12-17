"""Hero point data for the homepage, from the fsaverage5 template (FreeSurfer, shipped with nilearn).
16 bytes per point:
  0-2  surface x,y,z (Int8, 0.72 mm units, centred)
  3-5  voxel x,y,z (Int8): grid cell inside the pial surface (4.3 mm grid)
  6-8  embedding x,y,z (Int8): position in the cluster view
  9    sulcal depth (7 bits) << 1
  10   network id (0..6)
  11-14 parcel id (0..99) for four generated individuals
  15   border bits, one per individual
Parcels: 50 compact regions per hemisphere (k-means on the sphere). Each individual moves the region centres a
little, so the same region keeps its id while its borders shift. Networks: 7 bilateral groups of regions.
All of it is generated for the animation; none of it is a published atlas or a measured subject.
"""
import gzip, base64, zlib, re, sys, numpy as np
from scipy.spatial import cKDTree
src, out = sys.argv[1], sys.argv[2]
U, G, K, S_IND, NET = 0.72, 6, 50, 4, 7

def arrays(path):
    xml = gzip.open(path, 'rb').read().decode('utf-8', 'replace'); res = []
    for m in re.finditer(r'<DataArray([^>]*)>(.*?)</DataArray>', xml, re.S):
        attr = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
        raw = base64.b64decode(re.search(r'<Data>(.*?)</Data>', m.group(2), re.S).group(1).strip())
        if 'GZip' in attr['Encoding']: raw = zlib.decompress(raw)
        dt = {'NIFTI_TYPE_FLOAT32': 'f4', 'NIFTI_TYPE_INT32': 'i4'}[attr['DataType']]
        a = np.frombuffer(raw, dtype=('<' if attr.get('Endian', 'LittleEndian') == 'LittleEndian' else '>') + dt)
        res.append(a.reshape([int(attr[f'Dim{i}']) for i in range(int(attr['Dimensionality']))]))
    return res

rng = np.random.default_rng(11)
hemis = []
for side in ['left', 'right']:
    xyz, faces = arrays(f'{src}/pial_{side}.gii.gz')
    sph = arrays(f'{src}/sphere_{side}.gii.gz')[0].astype('f8')
    sulc = arrays(f'{src}/sulc_{side}.gii.gz')[0].astype('f8')
    sph /= np.linalg.norm(sph, axis=1, keepdims=True)
    c = [sph[rng.integers(len(sph))]]
    for _ in range(K - 1):
        d = np.min(((sph[:, None] - np.array(c)[None]) ** 2).sum(-1), 1); c.append(sph[rng.choice(len(sph), p=d / d.sum())])
    c = np.array(c)
    for _ in range(40):
        lab = (sph @ c.T).argmax(1)
        c = np.array([sph[lab == k].mean(0) for k in range(K)]); c /= np.linalg.norm(c, axis=1, keepdims=True)
    labs, borders = [], []
    for s in range(S_IND):
        cs = c + (0 if s == 0 else rng.normal(0, .085, c.shape)); cs /= np.linalg.norm(cs, axis=1, keepdims=True)
        bias = 0 if s == 0 else rng.normal(0, .012, K)
        lab = (sph @ cs.T + bias).argmax(1)
        border = np.zeros(len(xyz), bool)
        for a, b in [(0, 1), (1, 2), (2, 0)]:
            i, j = faces[:, a], faces[:, b]; diff = lab[i] != lab[j]
            border[np.where(lab[i] > lab[j], i, j)[diff]] = True
        labs.append(lab); borders.append(border)
    hemis.append((xyz.astype('f8'), faces, np.array(labs), sulc, np.array(borders)))

allxyz = np.concatenate([h[0] for h in hemis]); centre = (allxyz.max(0) + allxyz.min(0)) / 2
unit = lambda p: (p - centre) / U

def inside(verts, faces):
    A, B, C = verts[faces[:, 0]], verts[faces[:, 1]], verts[faces[:, 2]]
    lo, hi = np.floor(verts.min(0) / G).astype(int), np.ceil(verts.max(0) / G).astype(int)
    cells = []
    for gz in range(lo[2], hi[2] + 1):
        z0 = gz * G + 0.0137
        tz = (np.minimum(np.minimum(A[:, 2], B[:, 2]), C[:, 2]) <= z0) & (np.maximum(np.maximum(A[:, 2], B[:, 2]), C[:, 2]) >= z0)
        a, b, c = A[tz], B[tz], C[tz]
        for gy in range(lo[1], hi[1] + 1):
            y0 = gy * G + 0.0071
            d = (b[:, 1] - c[:, 1]) * (a[:, 2] - c[:, 2]) + (c[:, 2] - b[:, 2]) * (a[:, 1] - c[:, 1])
            ok = np.abs(d) > 1e-12
            w0 = np.where(ok, ((b[:, 1] - c[:, 1]) * (z0 - c[:, 2]) + (c[:, 2] - b[:, 2]) * (y0 - c[:, 1])) / np.where(ok, d, 1), -1)
            w1 = np.where(ok, ((c[:, 1] - a[:, 1]) * (z0 - c[:, 2]) + (a[:, 2] - c[:, 2]) * (y0 - c[:, 1])) / np.where(ok, d, 1), -1)
            w2 = 1 - w0 - w1; hit = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
            xs = np.sort(w0[hit] * a[hit, 0] + w1[hit] * b[hit, 0] + w2[hit] * c[hit, 0])
            for k in range(0, len(xs) - 1, 2):
                for gx in range(int(np.ceil(xs[k] / G)), int(np.floor(xs[k + 1] / G)) + 1): cells.append((gx, gy, gz))
    return cells

vox = sorted({c for h in hemis for c in inside(unit(h[0]), h[1])})
V = np.array(vox, dtype='f8') * G
n0 = len(hemis[0][0])
P = np.concatenate([unit(h[0]) for h in hemis])
L = np.concatenate([h[2] + i * K for i, h in enumerate(hemis)], 1)          # (S_IND, N)
Sd = np.concatenate([h[3] for h in hemis]); Bd = np.concatenate([h[4] for h in hemis], 1)

# voxel target per point: every voxel gets its own surface point, the rest double up
tree = cKDTree(P); depth, _ = tree.query(V); target = np.full(len(P), -1); free = np.ones(len(P), bool)
for v in np.argsort(depth):
    k = 16
    while True:
        _, idx = tree.query(V[v], k=min(k, len(P))); idx = np.atleast_1d(idx); cand = idx[free[idx]]
        if len(cand): target[cand[0]] = v; free[cand[0]] = False; break
        k *= 4
vt = cKDTree(V); rest = np.where(target < 0)[0]
hc = np.array([P[:n0].mean(0), P[n0:].mean(0)])[(rest >= n0).astype(int)]
_, near = vt.query(hc + (P[rest] - hc) * rng.random((len(rest), 1)) ** (1 / 3)); target[rest] = near
primary = np.setdiff1d(np.arange(len(P)), rest)
order = np.concatenate([rng.permutation(primary), rng.permutation(rest)])

# networks: about 20 bilateral patches of neighbouring regions, dealt out to 7 networks so that touching patches
# differ. Each network is then spread over several lobes, the way functional networks are.
cen = np.array([P[L[0] == k].mean(0) for k in range(2 * K)]); feat = np.c_[np.abs(cen[:, 0]) * .7, cen[:, 1], cen[:, 2]]
NP = 20; pc = feat[rng.choice(len(feat), NP, replace=False)]
for _ in range(60):
    patch = ((feat[:, None] - pc[None]) ** 2).sum(-1).argmin(1); pc = np.array([feat[patch == k].mean(0) if (patch == k).any() else pc[k] for k in range(NP)])
dist = np.sqrt(((pc[:, None] - pc[None]) ** 2).sum(-1)); np.fill_diagonal(dist, 1e9)
pnet = np.full(NP, -1); load = np.zeros(NET)
for k in np.argsort(-pc[:, 1]):
    nb = [j for j in np.argsort(dist[k])[:5] if pnet[j] >= 0]
    score = load * 1.0 + np.array([sum(3.0 / (1 + abs(n - pnet[j])) ** 2 if abs(n - pnet[j]) < 2 else 0 for j in nb) * 600 for n in range(NET)])
    pnet[k] = int(np.argmin(score + rng.random(NET))); load[pnet[k]] += (patch == k).sum() * 200
net = pnet[patch]
# embedding: one cloud per network, with a small blob per region inside it
gold = np.pi * (3 - 5 ** .5); cc = []
for k in range(NET):
    zz = 1 - 2 * (k + .5) / NET; r = (1 - zz * zz) ** .5; cc.append([np.cos(k * gold) * r * 76, np.sin(k * gold) * r * 52, zz * 56])
cc = np.array(cc); sub = cc[net] + rng.normal(0, 12.5, (2 * K, 3))
E = sub[L[0]] + rng.normal(0, 4.6, (len(P), 3)) * (1 + .5 * rng.random((len(P), 1)))

q = lambda a: np.clip(np.round(a), -127, 127).astype('i1').view('u1')
s7 = (np.clip((Sd - Sd.min()) / (Sd.max() - Sd.min()) * 127, 0, 127).astype('u1') << 1)
bits = sum(Bd[s].astype('u1') << s for s in range(S_IND))
buf = np.concatenate([q(P), q(V[target]), q(E), s7[:, None], net[L[0]][:, None].astype('u1'), L.T.astype('u1'), bits[:, None].astype('u1')], 1)[order]
assert buf.shape[1] == 16
open(out, 'wb').write(buf.tobytes())
print(len(P), 'points', len(V), 'voxels', buf.nbytes, 'bytes; primary', len(primary), '; network sizes', np.bincount(net[L[0]]).tolist(),
      '; label change vs individual 1', [round(float((L[s] != L[0]).mean()), 3) for s in range(1, S_IND)])

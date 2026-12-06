# python cmp.py name1 name2 ...  -> table of result/area per click across configs
import sys, json
names = sys.argv[1:]
R = {n: {r['id']: r for r in json.load(open(f'res_{n}.json'))['out']} for n in names}
ids = list(R[names[0]].keys())
print('id   ' + ''.join(f'{n:>10}' for n in names))
for i in ids:
    row = []
    for n in names:
        r = R[n][i]
        row.append(f"{r['area']:>10}" if r['why'] == 'ok' else f"{r['why'][:6]:>10}")
    print(f'{i:5}' + ''.join(row))
for n in names:
    rs = R[n].values()
    print(n, 'fields ok', sum(r['why'] == 'ok' for r in rs if r['id'][0] == 'F'), '/', sum(r['id'][0] == 'F' for r in rs),
          ' nonfield rejected', sum(r['why'] != 'ok' for r in rs if r['id'][0] == 'N'), '/', sum(r['id'][0] == 'N' for r in rs))

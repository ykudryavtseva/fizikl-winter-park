"""Read private aggregate park analytics. Credentials stay in an ignored local file."""
import argparse,json,sys
from pathlib import Path
from datetime import datetime,timedelta,timezone
from urllib.parse import urlencode
from urllib.request import Request,urlopen
from urllib.error import HTTPError,URLError

parser=argparse.ArgumentParser();parser.add_argument('--days',type=int,default=7);parser.add_argument('--from',dest='start');parser.add_argument('--to',dest='end');parser.add_argument('--json',action='store_true');args=parser.parse_args()
if not 1<=args.days<=366:parser.error('--days must be 1..366')
config=Path(__file__).with_name('.analytics-credentials.json')
try:
 settings=json.loads(config.read_text(encoding='utf-8'))
 today=datetime.now(timezone(timedelta(hours=3))).date();end=args.end or today.isoformat();start=args.start or (datetime.strptime(end,'%Y-%m-%d').date()-timedelta(days=args.days-1)).isoformat()
 request=Request(settings['api_base'].rstrip('/')+'/api/santa/analytics/report?'+urlencode({'from':start,'to':end}),headers={'Authorization':'Bearer '+settings['read_token']})
 with urlopen(request,timeout=25) as response:data=json.load(response)
except FileNotFoundError:raise SystemExit('Private analytics credentials are not configured on this computer.')
except HTTPError as error:raise SystemExit('Private analytics request failed (HTTP '+str(error.code)+').')
except (ValueError,KeyError,URLError):raise SystemExit('Could not read the private analytics report.')
if args.json:print(json.dumps(data,ensure_ascii=False,indent=2));sys.exit()
print('Парк Физикл: '+data['start']+' - '+data['end']+' (Москва)')
print('Сбор статистики подключён: '+data.get('tracking_since','неизвестно')+'; за более раннее время данных нет.')
print('Уникальных браузеров: '+str(data['browsers']))
print('Посещений (сессий): '+str(data['sessions']))
print('Загрузок страниц: '+str(data['pageviews']))
print('\nПо дням: дата | браузеры | посещения | страницы')
for row in data['daily']:print(row['day']+' | '+str(row['browsers'])+' | '+str(row['sessions'])+' | '+str(row['pageviews']))
print('\nОткрытия активностей:')
labels={'wish':'Шар желаний','bingo':'Бинго','santa':'Тайный Санта','quest':'Квест','snowballs':'Снежки'}
for key,value in sorted(data['activities'].items(),key=lambda x:-x[1]):print(labels.get(key,key)+': '+str(value))

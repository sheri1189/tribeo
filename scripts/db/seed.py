# Writes supabase/seed.sql from the lists below. Run: python -I scripts/db/seed.py
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

INTERESTS = {
 'technology': ('Technology', 'Gadgets,Artificial intelligence,Robotics,Smart homes,Cybersecurity,Space tech'),
 'programming': ('Programming', 'Web development,Mobile apps,Game development,Data science,Open source,Cloud computing'),
 'sports': ('Sports', 'Football,Cricket,Basketball,Badminton,Tennis,Table tennis,Swimming,Volleyball,Hockey,Martial arts'),
 'travel': ('Travelling', 'Road trips,Backpacking,City breaks,Camping,Mountain trips,Beach holidays,Cultural tours'),
 'photography': ('Photography', 'Street photography,Portraits,Wildlife photography,Film cameras,Drone photography'),
 'music': ('Music', 'Live concerts,Singing,Guitar,Piano,Pop music,Rock music,Classical music,Qawwali,Hip hop,DJing'),
 'movies': ('Movies', 'Cinema,Documentaries,Anime,TV series,Filmmaking,Theatre'),
 'gaming': ('Gaming', 'Console games,PC games,Mobile games,Board games,Chess,Card games,Esports'),
 'reading': ('Reading', 'Fiction,Non-fiction,Poetry,Comics,Book clubs,Writing'),
 'fitness': ('Fitness', 'Gym,Running,Yoga,Cycling,Hiking,Walking,Weightlifting,Meditation'),
 'food': ('Food', 'Street food,Cooking,Baking,Trying restaurants,Vegetarian food,Barbecue'),
 'business': ('Business', 'Entrepreneurship,Startups,Investing,Marketing,Freelancing,Public speaking'),
 'art': ('Art', 'Drawing,Painting,Calligraphy,Graphic design,Crafts,Museums,Fashion,Interior design'),
 'nature': ('Nature', 'Gardening,Birdwatching,Pets,Stargazing,Environment'),
 'coffee': ('Coffee', 'Specialty coffee,Tea,Cafe hopping'),
 'social': ('Social activities', 'Volunteering,Networking,Language exchange,Trivia nights,Community events,Debating'),
}
COUNTRIES = {
 'PK': ('Pakistan', [('Faisalabad',31.418,73.079),('Lahore',31.550,74.344),('Karachi',24.861,67.010),('Islamabad',33.684,73.048),('Rawalpindi',33.599,73.044),('Multan',30.158,71.524),('Peshawar',34.015,71.525),('Sialkot',32.494,74.522),('Gujranwala',32.188,74.195),('Quetta',30.180,66.975),('Hyderabad',25.396,68.358)]),
 'US': ('United States', [('New York',40.713,-74.006),('Los Angeles',34.052,-118.244),('Chicago',41.878,-87.630),('Houston',29.760,-95.370),('San Francisco',37.775,-122.419),('Seattle',47.606,-122.332),('Boston',42.360,-71.059),('Miami',25.762,-80.192)]),
 'GB': ('United Kingdom', [('London',51.507,-0.128),('Manchester',53.481,-2.242),('Birmingham',52.486,-1.890),('Edinburgh',55.953,-3.188)]),
 'CA': ('Canada', [('Toronto',43.653,-79.383),('Vancouver',49.283,-123.121),('Montreal',45.502,-73.567)]),
 'AE': ('United Arab Emirates', [('Dubai',25.205,55.271),('Abu Dhabi',24.454,54.377),('Sharjah',25.346,55.421)]),
 'SA': ('Saudi Arabia', [('Riyadh',24.714,46.675),('Jeddah',21.485,39.192),('Dammam',26.421,50.088)]),
 'IN': ('India', [('Mumbai',19.076,72.878),('Delhi',28.704,77.102),('Bengaluru',12.972,77.595),('Hyderabad',17.385,78.487)]),
 'BD': ('Bangladesh', [('Dhaka',23.810,90.413),('Chattogram',22.357,91.783)]),
 'DE': ('Germany', [('Berlin',52.520,13.405),('Munich',48.135,11.582),('Hamburg',53.551,9.994)]),
 'FR': ('France', [('Paris',48.857,2.352),('Lyon',45.764,4.836)]),
 'ES': ('Spain', [('Madrid',40.417,-3.704),('Barcelona',41.385,2.173)]),
 'IT': ('Italy', [('Rome',41.903,12.496),('Milan',45.464,9.190)]),
 'NL': ('Netherlands', [('Amsterdam',52.368,4.904),('Rotterdam',51.924,4.478)]),
 'TR': ('Turkey', [('Istanbul',41.008,28.978),('Ankara',39.933,32.860)]),
 'EG': ('Egypt', [('Cairo',30.044,31.236),('Alexandria',31.200,29.919)]),
 'QA': ('Qatar', [('Doha',25.285,51.531)]),
 'KW': ('Kuwait', [('Kuwait City',29.376,47.977)]),
 'OM': ('Oman', [('Muscat',23.588,58.383)]),
 'MY': ('Malaysia', [('Kuala Lumpur',3.139,101.687)]),
 'SG': ('Singapore', [('Singapore',1.352,103.820)]),
 'ID': ('Indonesia', [('Jakarta',-6.209,106.846)]),
 'JP': ('Japan', [('Tokyo',35.677,139.650),('Osaka',34.694,135.502)]),
 'CN': ('China', [('Shanghai',31.230,121.474),('Beijing',39.904,116.407)]),
 'AU': ('Australia', [('Sydney',-33.869,151.209),('Melbourne',-37.814,144.963)]),
 'NZ': ('New Zealand', [('Auckland',-36.848,174.763)]),
 'ZA': ('South Africa', [('Johannesburg',-26.204,28.047),('Cape Town',-33.925,18.424)]),
 'NG': ('Nigeria', [('Lagos',6.524,3.379),('Abuja',9.077,7.399)]),
 'KE': ('Kenya', [('Nairobi',-1.286,36.817)]),
 'BR': ('Brazil', [('Sao Paulo',-23.551,-46.633),('Rio de Janeiro',-22.907,-43.173)]),
 'MX': ('Mexico', [('Mexico City',19.433,-99.133)]),
}
CATEGORIES = {
 'event': 'Coffee Meetup,Dinner,Sports,Football,Cricket,Gaming,Hiking,Travelling,Networking,Study Meetup,Social Gathering',
 'table_talk': 'Coffee,Lunch,Dinner,Study,Networking,Casual meetup',
 'tribe': 'Sports,Food and coffee,Study,Technology,Arts,Travel,Business,Neighbourhood',
 'support': 'Problem,Idea,Safety,Account',
}
BASE = ['post', 'share', 'leave']
ROLES = {
 'member': BASE,
 'moderator': BASE + ['invite', 'remove_messages', 'approve_members'],
 'admin': BASE + ['invite', 'remove_messages', 'approve_members', 'remove_members', 'edit_tribe'],
 'owner': ['post', 'share', 'invite', 'remove_messages', 'approve_members', 'remove_members', 'edit_tribe', 'manage_roles', 'delete_tribe'],
}

q = lambda s: "'" + s.replace("'", "''") + "'"
slug = lambda s: re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')
out = ['-- Reference data. Generated by scripts/db/seed.py; safe to run again.']
out.append('insert into public.interest_categories (slug, name, position) values\n' + ',\n'.join(f"  ({q(k)}, {q(v[0])}, {i})" for i, (k, v) in enumerate(INTERESTS.items())) + '\non conflict (slug) do update set name = excluded.name, position = excluded.position;')
rows = [f"  ({q(k)}, {q(slug(n))}, {q(n)})" for k, v in INTERESTS.items() for n in v[1].split(',')]
out.append('insert into public.interests (category, slug, name) values\n' + ',\n'.join(rows) + '\non conflict (slug) do nothing;')
out.append('insert into public.countries (code, name) values\n' + ',\n'.join(f"  ({q(k)}, {q(v[0])})" for k, v in COUNTRIES.items()) + '\non conflict (code) do nothing;')
out.append('insert into public.cities (country_code, name, latitude, longitude) values\n' + ',\n'.join(f"  ({q(k)}, {q(n)}, {a}, {b})" for k, v in COUNTRIES.items() for n, a, b in v[1]) + '\non conflict (country_code, name) do nothing;')
out.append('insert into public.categories (kind, slug, name, position) values\n' + ',\n'.join(f"  ({q(k)}, {q(slug(n))}, {q(n)}, {i})" for k, v in CATEGORIES.items() for i, n in enumerate(v.split(','))) + '\non conflict (kind, slug) do nothing;')
out.append('insert into public.tribe_roles (role, permission) values\n' + ',\n'.join(f"  ({q(r)}, {q(p)})" for r, ps in ROLES.items() for p in ps) + '\non conflict do nothing;')
out.append("""insert into public.app_settings (key, value) values
  ('recommender_weights', '{"interests":30,"proximity":20,"mutual_friends":15,"activities":10,"completeness":5,"preferences":15,"recency":5}'),
  ('notification_categories', '["friend_requests","followers","messages","group_messages","tribes","events","referrals","table_talk","system"]')
on conflict (key) do nothing;""")
open(os.path.join(ROOT, 'supabase', 'seed.sql'), 'w', encoding='utf-8', newline='\n').write('\n\n'.join(out) + '\n')
print('interests', len(rows), 'cities', sum(len(v[1]) for v in COUNTRIES.values()))

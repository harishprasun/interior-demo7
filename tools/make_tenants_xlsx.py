"""One-off: creates the starter tenants.xlsx with demo customers and instructions."""
import os, json, hashlib
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
H = ['slug','status','expires','business_name','initials','tagline','designer_name','phone','phone_display','whatsapp','email','street','address','city','state','pincode','hours',
     'areas_served','map_query','google_maps_url','facebook','instagram','youtube','pinterest','linkedin','theme_preset','color_accent','color_accent2','color_dark','color_bg',
     'font_heading','font_body','visible_pages','hidden_pages','hidden_sections','extra_images','extra_videos','extra_storage_gb','admin_password_hash']
hp = lambda slug, pw: hashlib.sha256(f'{slug}:{pw}'.encode()).hexdigest()
rows = [
 dict(slug='demo',status='active',business_name='Kaveri Living Interiors',initials='KL',tagline='Interior design and turnkey execution for homes, offices and commercial spaces',designer_name='Principal designer name',
      phone='+919876543210',phone_display='+91 98765 43210',whatsapp='919876543210',email='hello@example.com',street='No. 12, Sample Street, T. Nagar',address='No. 12, Sample Street, T. Nagar, Chennai 600017',
      city='Chennai',state='Tamil Nadu',pincode='600017',hours='Mon–Sat, 10 AM – 7 PM',areas_served='Chennai, Coimbatore, Madurai, Tiruchirappalli, Salem, Tiruppur, Erode, Vellore, Tirunelveli',
      map_query='T. Nagar, Chennai, Tamil Nadu',google_maps_url='https://www.google.com/maps/search/?api=1&query=T.+Nagar,+Chennai',
      facebook='https://www.facebook.com/',instagram='https://www.instagram.com/',youtube='https://www.youtube.com/',pinterest='https://www.pinterest.com/',linkedin='https://www.linkedin.com/',
      theme_preset='ivory-brass',font_heading='Oswald',font_body='Poppins',admin_password_hash=hp('demo','demo@123')),
 dict(slug='noyyal-studio',status='active',expires='2027-06-30',business_name='Noyyal Design Studio',initials='ND',tagline='Calm, crafted interiors for Coimbatore homes',designer_name='Designer name',
      phone='+919000000001',phone_display='+91 90000 00001',whatsapp='919000000001',email='studio@example.com',street='Sample Road, RS Puram',address='Sample Road, RS Puram, Coimbatore 641002',
      city='Coimbatore',state='Tamil Nadu',pincode='641002',hours='Mon–Sat, 9:30 AM – 6:30 PM',areas_served='Coimbatore, Tiruppur, Erode, Pollachi, Ooty',
      map_query='RS Puram, Coimbatore',google_maps_url='https://www.google.com/maps/search/?api=1&query=RS+Puram,+Coimbatore',instagram='https://www.instagram.com/',
      theme_preset='sage-linen',font_heading='Playfair Display',font_body='Inter',
      visible_pages='about, home-interior-design, home-interior-design/*, projects, gallery, contact, privacy-policy, terms-and-conditions, sitemap',
      hidden_sections='home.pricing',admin_password_hash=hp('noyyal-studio','demo@123')),
 dict(slug='vaigai-interiors',status='active',business_name='Vaigai Interiors & Build',initials='VI',tagline='Home, office and commercial interiors in Madurai',designer_name='Designer name',
      phone='+919000000002',phone_display='+91 90000 00002',whatsapp='919000000002',email='hello@example.org',street='Sample Street, KK Nagar',address='Sample Street, KK Nagar, Madurai 625020',
      city='Madurai',state='Tamil Nadu',pincode='625020',areas_served='Madurai, Dindigul, Theni, Sivakasi, Virudhunagar',map_query='KK Nagar, Madurai',
      google_maps_url='https://www.google.com/maps/search/?api=1&query=KK+Nagar,+Madurai',facebook='https://www.facebook.com/',youtube='https://www.youtube.com/',
      theme_preset='terracotta',font_heading='Marcellus',font_body='Mulish',hidden_pages='blog, blog/*, team',extra_images='100',admin_password_hash=hp('vaigai-interiors','demo@123')),
]
wb = Workbook(); ws = wb.active; ws.title = 'Customers'
ws.append(H)
for r in rows: ws.append([r.get(h, '') for h in H])
bold = Font(bold=True, color='FFFFFF'); fill = PatternFill('solid', fgColor='14211D')
for c in ws[1]: c.font = bold; c.fill = fill; c.alignment = Alignment(vertical='center')
for col in ws.columns: ws.column_dimensions[col[0].column_letter].width = max(14, min(48, max(len(str(c.value or '')) for c in col) + 2))
ws.freeze_panes = 'B2'
dv = DataValidation(type='list', formula1='"active,disabled"', allow_blank=True); ws.add_data_validation(dv); dv.add('B2:B500')
dv2 = DataValidation(type='list', formula1='"ivory-brass,sandstone,sage-linen,midnight-gold,terracotta"', allow_blank=True); ws.add_data_validation(dv2); dv2.add('Z2:Z500')
fonts = '"Oswald,Poppins,Cormorant Garamond,Jost,Playfair Display,Inter,Marcellus,Mulish,DM Serif Display,DM Sans"'
dv3 = DataValidation(type='list', formula1=fonts, allow_blank=True); ws.add_data_validation(dv3); dv3.add('AE2:AF500')

pg = wb.create_sheet('Pages')
pg.append(['page_id (use in visible_pages / hidden_pages)', 'title', 'group']); [setattr(c, 'font', Font(bold=True)) for c in pg[1]]
for p in json.load(open(os.path.join(ROOT, 'data', 'pages.json'))): pg.append([p['id'], p['title'], p['group']])
pg.append(['home-interior-design/*', 'All home interior service pages', 'Wildcard'])
pg.append(['office-interior/*', 'All office interior service pages', 'Wildcard'])
pg.append(['commercial-interior/*', 'All commercial interior service pages', 'Wildcard'])
pg.append(['projects/*', 'All project detail pages', 'Wildcard'])
pg.append(['blog/*', 'All journal articles', 'Wildcard'])
pg.column_dimensions['A'].width = 52; pg.column_dimensions['B'].width = 44; pg.column_dimensions['C'].width = 20

sec = wb.create_sheet('Sections')
sec.append(['section_id (use in hidden_sections)', 'where']); [setattr(c, 'font', Font(bold=True)) for c in sec[1]]
for s, w in [('home.hero','Home: hero'),('home.trust','Home: trust strip'),('home.portfolio','Home: portfolio preview'),('home.services','Home: services'),('home.showreel','Home: showreel video'),
             ('home.process','Home: process'),('home.why','Home: why choose us'),('home.testimonials','Home: testimonials'),('home.pricing','Home: pricing'),('home.areas','Home: service areas'),
             ('home.faq','Home: FAQ'),('home.instagram','Home: Instagram grid'),('home.cta','Home: CTA band'),('home.contact','Home: enquiry form + map'),('global.dock','All pages: bottom call/WhatsApp bar'),
             ('<page_id>.<section>','Any page: open the admin visual editor to see each section id')]:
    sec.append([s, w])
sec.column_dimensions['A'].width = 40; sec.column_dimensions['B'].width = 60

ins = wb.create_sheet('How to use', 0)
for line in ['HOW TO ADD A CUSTOMER',
 '1. Go to the Customers sheet and add a new row. "slug" becomes their link: https://<you>.github.io/<repo>/c/<slug>/',
 '2. Fill in business details. Phone/WhatsApp: digits with country code (919876543210). Links must start with https://',
 '3. Optional: expires (YYYY-MM-DD) hides the demo after that date. status = disabled hides it immediately.',
 '4. visible_pages: comma-separated page ids from the Pages sheet. Only these appear in the menu (Home is always shown). Leave blank to show all.',
 '   hidden_pages: the opposite (hide just these). Wildcards like office-interior/* cover a whole group.',
 '5. hidden_sections: comma-separated section ids from the Sections sheet.',
 '6. admin_password_hash: open /admin/, "Owner tools", type slug + password, copy the hash here. Never put plain passwords in this file.',
 '7. Commit tenants.xlsx to GitHub. The GitHub Action converts it to data/tenants.js and creates the /c/<slug>/ link (about 1 minute).',
 '   Or run locally:  python3 tools/excel_to_json.py',
 '',
 'Demo admin passwords for the sample rows: demo@123 (change them before sharing).']:
    ins.append([line])
ins['A1'].font = Font(bold=True, size=14); ins.column_dimensions['A'].width = 140
wb.save(os.path.join(ROOT, 'tenants.xlsx')); print('saved')

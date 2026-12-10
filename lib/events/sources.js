// Public source directory. A successful run means pages were read, not a complete calendar.
const source=(id,name,url,venue,linkPattern,area='Wakefield district')=>({id,name,url,venue,area,linkPattern,enabled:true,maxPages:12,horizonDays:90});
export const EVENT_SOURCES=[
 {...source('council-christmas','Wakefield Council Christmas events','https://www.wakefield.gov.uk/wakefield-events/christmas-in-the-wakefield-district',null,'^$','Wakefield'),maxPages:0},
 {...source('tileyard-christmas','Tileyard North Christmas Market listing','https://experiencewakefield.co.uk/event/tileyard-north-christmas-market/','Tileyard North','^$','Wakefield'),maxPages:0,detailPage:true},
 source('experience','Experience Wakefield','https://experiencewakefield.co.uk/whats-on/',null,'/event/'),
 source('wx','WX Wakefield Exchange','https://wxwakefield.co.uk/whats-on','WX Wakefield Exchange','/Whats-On/Details'),
 source('museums','Wakefield Museums and Castles','https://museumsandcastles.wakefield.gov.uk/whats-on/',null,'/whats-on/'),
 {...source('hepworth','The Hepworth Wakefield','https://hepworthwakefield.org/whats-on/','The Hepworth Wakefield','/whats-on/','Wakefield city centre'),maxBytes:3_000_000},
 {...source('rutland-mills','Rutland Mills at Tileyard North','https://rutlandmills.co.uk/events','Tileyard North','^$','Wakefield city centre'),maxPages:0},
 source('ncm','National Coal Mining Museum','https://www.ncm.org.uk/whats-on/','National Coal Mining Museum','/whats-on/'),
 source('ysp','Yorkshire Sculpture Park','https://ysp.org.uk/whats-on/events','Yorkshire Sculpture Park','/whats-on/'),
 source('cathedral','Wakefield Cathedral','https://www.wakefieldcathedral.org.uk/whats-happening/events/','Wakefield Cathedral','/events/'),
 source('theatre','Theatre Royal Wakefield','https://www.theatreroyalwakefield.co.uk/whats-on/','Theatre Royal Wakefield','/events/','Wakefield city centre'),
 source('arthouse','The Art House','https://the-arthouse.org.uk/exhibitions-events/','The Art House','/(?:events|exhibitions)/'),
 source('nostell','National Trust Nostell','https://www.nationaltrust.org.uk/visit/yorkshire/nostell/events','Nostell','/visit/yorkshire/nostell/events/'),
 source('fairburn','RSPB Fairburn Ings','https://www.rspb.org.uk/days-out/reserves/fairburn-ings','RSPB Fairburn Ings','/events/'),
 source('blacker-hall','Blacker Hall Farm','https://www.blackerhallfarmshop.co.uk/','Blacker Hall Farm Shop','/(?:blogs/news|products|pages)/'),
 source('copleys','Farmer Copleys','https://farmercopleys.co.uk/','Farmer Copleys','/(?:events|event|pumpkin|christmas)/'),
 source('libraries','Wakefield Libraries WordFest','https://www.wakefield.gov.uk/libraries-and-local-history/wordfest',null,'/libraries-and-local-history/'),
 source('races','Pontefract Racecourse','https://www.pontefract-races.co.uk/2026-fixtures/','Pontefract Racecourse','/(?:race|fixture|event)'),
];
// Public query-time source; not part of the scheduled ingestion catalogue.
const horburyConsort={...source('horbury-consort','St Peter’s Consort','https://www.stpetersconsort.co.uk/','Horbury Church','^$','Horbury'),maxPages:0};
const parishCarolSources=[
 {...source('trinity-ossett-carols','Trinity Church, Ossett','https://www.achurchnearyou.com/church/10848/service-and-events/events/1386364/','Trinity Church, Ossett','^$','Ossett'),maxPages:0},
 {...source('south-ossett-carols','Christ Church, South Ossett','https://www.achurchnearyou.com/church/18148/news/186910/christmas-services/','Christ Church, South Ossett','^$','Ossett'),maxPages:0},
];
const seasonalParishes=[
 ['lupset-christingle',18189,'events/1381620','St George’s, Lupset','Lupset','WF2 8AA','christingle'],
 ['lupset-midnight',18189,'events/1381646','St George’s, Lupset','Lupset','WF2 8AA','midnight-mass'],
 ['st-john-midnight',7365,'events/892256','St John’s Church, Wakefield','Wakefield city centre','WF1 2QU','midnight-mass'],
 ['knottingley-christingle',18170,'','St Botolph’s, Knottingley','Knottingley','WF11 9AN','christingle'],
].map(([id,church,path,venue,area,postcode,serviceKind])=>({
 ...source(id,venue,`https://www.achurchnearyou.com/church/${church}/service-and-events/${path ? path+'/' : ''}`,venue,'^$',area),
 maxPages:0,postcode,serviceKind,
}));
export function getSource(id){return id==='horbury-consort'?horburyConsort:EVENT_SOURCES.find(s=>s.id===id)||parishCarolSources.find(s=>s.id===id)||seasonalParishes.find(s=>s.id===id);}
export function allowedUrl(value,source,base=source.url){
 try{const u=new URL(value,base),h=new URL(source.url).hostname.replace(/^www\./,'');
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hostname.replace(/^www\./,'')!==h)return null;
 if(/\.(?:pdf|png|jpe?g|webp|svg|zip|css|js)$/i.test(u.pathname))return null;
 u.hash='';['utm_source','utm_medium','utm_campaign','fbclid','gclid'].forEach(k=>u.searchParams.delete(k));
 return u.toString();}catch{return null;}
}

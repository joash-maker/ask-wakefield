// Hot chocolate listings checked online by hand. These are menu checks only:
// nobody visited or phoned, and stock on the day is not confirmed. Menus change,
// so an entry stops counting after 30 days unless it is checked again.
export const CHECKED_DRINKS=[
  {name:/^coffee ?write\b/i,address:/Marygate|WF1 1NX/i,url:'https://www.coffeewritewakefield.co.uk/',basis:'own',checkedOn:'2026-11-28'},
  {name:/^bob\s*(?:&|and)\s*bert[’']?s\b/i,address:/Trinity Walk/i,url:'https://bobandberts.co.uk/wp-content/uploads/2026/04/ONLINE-MENUS.pdf',basis:'chain',checkedOn:'2026-11-28'},
];
const VALID_MS=30*86400000;
export function checkedDrink(place,now=new Date()) {
  return CHECKED_DRINKS.find(entry=>{
    const age=+now-Date.parse(entry.checkedOn+'T00:00:00Z');
    return age>=0&&age<VALID_MS&&entry.name.test(place.name||'')&&entry.address.test(place.address||'');
  })||null;
}
export function markCheckedDrinks(places,now=new Date()) {
  return places.map(p=>{
    const entry=checkedDrink(p,now);
    return entry?{...p,hotChocolateMenu:true,menuSourceUrl:entry.url,menuBasis:entry.basis,menuCheckedOn:entry.checkedOn}:p;
  });
}
export function checkedMenuSentence(p) {
  const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/London'}).format(new Date(p.menuCheckedOn+'T12:00:00Z'));
  return p.menuBasis==='chain'
    ?` The chain’s [online menu](${p.menuSourceUrl}) listed hot chocolate when checked on ${date}. It doesn’t name this branch, so I haven’t confirmed availability there.`
    :` Its [own menu](${p.menuSourceUrl}) listed hot chocolate when checked online on ${date}, though I haven’t confirmed availability on the day.`;
}

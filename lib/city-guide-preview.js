export function isCityGuidePreview(){
 return process.env.VERCEL_ENV==='preview' &&
  (['preview/lokki-city-guide','preview/wakefield-guide-polish','preview/chat-signoff'].includes(process.env.VERCEL_GIT_COMMIT_REF)||process.env.AW_CITY_GUIDE_PREVIEW==='true');
}
export function previewUnavailable(res){
 res.setHeader('Cache-Control','no-store');
 return res.status(503).json({error:'This is a read-only city guide preview. Use the live site to submit a listing.'});
}

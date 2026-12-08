export function isCityGuidePreview(){
 return process.env.VERCEL_ENV==='preview' &&
  (process.env.VERCEL_GIT_COMMIT_REF==='preview/lokki-city-guide'||process.env.AW_CITY_GUIDE_PREVIEW==='true');
}
export function previewUnavailable(res){
 res.setHeader('Cache-Control','no-store');
 return res.status(503).json({error:'This is a read-only city guide preview. Use the live site to submit a listing.'});
}

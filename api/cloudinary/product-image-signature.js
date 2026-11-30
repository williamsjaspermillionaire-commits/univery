const crypto = require("node:crypto");
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const PUBLIC_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || "";
const CLOUDINARY_CLOUD = process.env.CLOUDINARY_CLOUD_NAME || "";
const CLOUDINARY_KEY = process.env.CLOUDINARY_API_KEY || "";
const CLOUDINARY_SECRET = process.env.CLOUDINARY_API_SECRET || "";

function json(res,status,body){res.status(status).setHeader("Content-Type","application/json; charset=utf-8");res.end(JSON.stringify(body));}
module.exports=async function cloudinaryProductUploadSignature(req,res){
 if(req.method!=="POST")return json(res,405,{error:"Method not allowed."});
 if(!SUPABASE_URL||!PUBLIC_KEY||!CLOUDINARY_CLOUD||!CLOUDINARY_KEY||!CLOUDINARY_SECRET)return json(res,503,{error:"Image upload is not configured yet."});
 try{
  const token=String(req.headers.authorization||"").match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return json(res,401,{error:"Sign in to upload product images."});
  const auth=await fetch(SUPABASE_URL+"/auth/v1/user",{headers:{apikey:PUBLIC_KEY,Authorization:"Bearer "+token}});
  const user=await auth.json().catch(()=>null);
  if(!auth.ok||!user?.id)return json(res,401,{error:"Your session expired. Sign in again."});
  const body=req.body&&typeof req.body==="object"?req.body:{};
  const businessId=String(body.businessId||"");
  if(!/^[0-9a-f-]{36}$/i.test(businessId))return json(res,400,{error:"Invalid merchant business."});
  const businessResponse=await fetch(SUPABASE_URL+"/rest/v1/merchant_businesses?select=id,owner_id,status&id=eq."+encodeURIComponent(businessId)+"&owner_id=eq."+encodeURIComponent(user.id)+"&limit=1",{headers:{apikey:PUBLIC_KEY,Authorization:"Bearer "+token}});
  const businesses=await businessResponse.json().catch(()=>[]);
  if(!businessResponse.ok||!businesses?.[0])return json(res,403,{error:"You do not own this merchant store."});
  if(businesses[0].status!=="approved")return json(res,403,{error:"Only approved merchants can upload product images."});
  const timestamp=Math.floor(Date.now()/1000);
  const folder="univery/merchant-products/"+businessId;
  const publicId="product-"+crypto.randomUUID();
  const params={folder,public_id:publicId,timestamp};
  const signature=crypto.createHash("sha1").update(Object.keys(params).sort().map(k=>k+"="+params[k]).join("&")+CLOUDINARY_SECRET).digest("hex");
  return json(res,200,{cloudName:CLOUDINARY_CLOUD,apiKey:CLOUDINARY_KEY,timestamp,folder,publicId,signature});
 }catch(e){return json(res,500,{error:"Could not authorize product image upload."});}
};

// No hosted model or metered AI service is used by Retail Buddy.
module.exports=(req,res)=>{res.setHeader('Cache-Control','no-store');return res.status(410).json({error:'Hosted AI disabled. Use Retail Buddy AI in your browser.'});};

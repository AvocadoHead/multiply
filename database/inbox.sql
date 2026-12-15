-- Run only in the project SQL Editor. Treat all messages as untrusted text.
select received,category,message from private.feedback
where received>now()-interval '90 days' order by received desc limit 100;

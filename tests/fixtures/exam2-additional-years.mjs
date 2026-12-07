const checks = [];
const q = (year, question, topic, source, expected, notes) => checks.push({
  year, question, topic, checks: [{ source, expected }], ...(notes ? { notes } : {}),
});
const a = (question, topic, source, expected, notes) => q(2018, question, topic, source, expected, notes);
a('B1a','Global quartic minimum','define f(x)=3*x^4+4*x^3-12*x^2:{f(nfMin(f(x),x,-4,4)),nfMin(f(x),x,-4,4)}','{-32, -2}');
a('B1b','Minimum height after translation','solve(-32+b>0,b)','b>32','Use the global minimum from B1a.');
a('B1c','Tangent gradient for a quartic','d(3*x^4+4*x^3-12*x^2,x)|x=-1/3','80/9');
a('B1g','Linear factor of a symbolic cubic','factor(12*x^3+12*x^2+12*(a-2)*x-12*a,x)','12*(x-1)*(x^2+2*x+a)');
a('B4a','Normal interval probability','round(normCdf(60,90,68,8),3)',0.838);
a('B4bi','Conditional probability','round(.09/.29,3)',0.310);
a('B4bii','Independence criterion','9/100=29/100*1587/10000','false');
a('B4ci','Binomial point probability','round(binomPdf(16,.1587,1),3)',0.190);
a('B4cii','Binomial tail for a sample proportion','round(binomCdf(16,.1587,2,16),3)',0.747);
a('B4ciii','Minimum binomial sample size','invBinomN(.01,.1587,1)',39,'Use the least trial count with at least two successes, checking the strict threshold.');
a('B4di','Centre of a confidence interval','(102/1000+145/1000)/2','247/2000');
a('B4dii','Compare a reported population rate with an interval','.1587>.145','true');
a('B4e','Improper integral for a Weibull mean','round(nInt(t*(3/50)*(t/50)^2*exp(-(t/50)^3),t,0,∞),1)',44.6);
a('B4f','Probability below a duration threshold','round(1-exp(-(15/50)^3),4)',0.0266);
a('B4g','Total probability with two subgroups','round((1-exp(-(15/50)^3)-(1/7)*.05)/(6/7),4)',0.0227);

const b = (question, topic, source, expected, notes) => q(2020, question, topic, source, expected, notes);
b('B1a','Recover a polynomial scale','solve(a*(0+2)^2*(0-2)^2=4,a)','a=1/4');
b('B1b','Expand a shifted quartic','expand((x+2)^2*(x-2)^2/4,x)','(1/4)*x^4-2*x^2+4');
b('B2a','Evaluate north-bank height','20*cos(pi*50/100)+40-30','10');
b('B2b','Eastward intersection with the bank','solve(20*cos(pi*x/100)+40=30,x)|50≤x≤100','x=200/3');
b('B2d','Integrate the width between the banks','integral((20*cos(pi*x/100)+40)-(20*cos(pi*x/100)+30),x,0,200)','2000');
b('B2e','Area below a horizontal datum','round(2*integral(-20*cos(pi*x/100),x,50,200/3)+10*(400/3-200/3),0)',837);
b('B2f','Parameter bound from the largest river width','solve(10+(k-1)*60<20 and k≥1,k)','k≥1 and k<7/6');
b('B3a','Normal quantile to the nearest minute','round(invNorm(0.6,0,4),0)',1);
b('B3b','Truncated normal probability','round(normCdf(0,3,0,4)/normCdf(0,∞,0,4),3)',0.547);
b('B3d','Binomial lower tail','round(binomCdf(8,.85,3),3)',0.003);
b('B3eii','Minimum trials from a complement','ceiling(ln(.05)/ln(.85))',19);
b('B3f','Mixture proportions on parameter endpoints','{(85/100-75/100)/(85/100-3/10),(85/100-75/100)/(85/100-7/10)}','{2/11, 2/3}');
b('B4a','Slope at a curve point','d(2*x*exp(1-x^2),x)|x=1','-2');
b('B5a','Tangent intercept at a parameter','solve(tangentLine(x^3-x,x,2)=0,x)','x=16/11','A numeric contact point checks the intercept formula.');

const c = (question, topic, source, expected, notes) => q(2021, question, topic, source, expected, notes);
const box = '2*x*(25-2*x)*(25-x)';
c('B1a','Cubic volume model equivalence','expand(x*(50-2*x)*(25-2*x)-('+box+'),x)','0');
c('B1b','Physical dimensions restrict the domain','solve(x>0 and 25-2*x>0 and 50-2*x>0,x)','x>0 and x<25/2');
c('B1c','Derivative of the volume polynomial','expand(d('+box+',x),x)','12*x^2-300*x+1250');
c('B1d','Optimize a box volume','nfMax('+box+',x,0,25/2)',25*(3-Math.sqrt(3))/6);
c('B1e','Fraction of material removed','100*4*5^2/(25*50)','8');
c('B1fi','Parameter-dependent physical domain','solve(x>0 and 25-2*x>0,x)','x>0 and x<25/2','Symbolic domain is 0 < x < h/2 for h > 0.');
c('B1g','Maximum volume from a square sheet','solve(d(x*(24-2*x)^2,x)=0,x)|0<x<12','x=4','Checks the symbolic optimum at a fixed sheet width.');
c('B2a','Right-endpoint rectangle width','1/4','1/4');
c('B2b','Right-endpoint rectangle approximation','sum(seq((k/4)^2/4,k,1,4))','15/32');
c('B2c','Exact area under a parabola','integral(x^2,x,0,1)','1/3');
c('B2e','Area between square root and parabola','integral(sqrt(x)-x^2,x,0,1)','1/3');
c('B3a','Domain of a difference of logarithms','solve(x^2-1>0 and 1-x>0,x)','x<-1','The range needs a separate observation after simplifying on this domain.');
c('B3bi','Slope of logarithmic difference at a point','d(ln(x^2-1)-ln(1-x),x)|x=-2','-1');
c('B3bii','Slope of the perpendicular','-1/(d(ln(x^2-1)-ln(1-x),x)|x=-2)','1');
c('B4a','Normal upper tail','round(normCdf(11,∞,10,.8),3)',0.106);
c('B4b','Normal 80th percentile','round(invNorm(.8,10,.8),1)',10.7);
c('B4c','Sample-proportion standard deviation','sqrt(.08*.92/25)',Math.sqrt(.08*.92/25));
c('B4d','Binomial sample proportion above a threshold','round(binomCdf(25,.08,3,25),3)',0.323);
c('B4e','Upper support of a piecewise density','50','50','Read the endpoint from the stated support.');
c('B4f','Median in the second branch of a piecewise density','round(nSolve(integral(x/500,x,0,20)+integral((50-x)/750,x,20,m)=.5,m,20,50),1)',22.6);

const d = (question, topic, source, expected, notes) => q(2022, question, topic, source, expected, notes);
d('B1a','Axis of symmetry of a quadratic','solve(d(x^2/12,x)=0,x)','x=0');
d('B1b','Differentiate the quadratic','d(x^2/12,x)','(1/6)*x');
d('B1c','Tangent of a given slope','tangentLine(x^2/12,x,-12)|x=0','-12','Solve x/6 = -2 to locate the tangent point.');
d('B2ai','Initial rabbit population','1700*sin(0)+2500','2500');
d('B2aii','Rabbit population extrema','{2500-1700,2500+1700}','{800, 4200}');
d('B2aiii','Rabbit population period','2*(120-40)','160');
d('B3ai','Binomial endpoint probability','binomPdf(5,1/2,5)',1/32);
d('B3aii','Binomial lower-cutoff tail','binomCdf(5,1/2,2,5)',13/16);
d('B3aiii','Conditional binomial probability','round(binomCdf(5,1/2,2,4)/binomCdf(5,1/2,0,4),3)',0.806);
d('B3aiv','Binomial standard deviation','sqrt(5*(1/2)*(1/2))',Math.sqrt(5)/2);
const pdf = 'a*h^2+b*h+c';
d('B3bii','Fit a continuous density from three integrals',
  'linSolve(system(integral('+pdf+',h,3/2,3)=1,integral('+pdf+',h,3/2,2)=7/20,integral('+pdf+',h,5/2,3)=1/4),{a,b,c})',
  '{-4/5, 17/5, -167/60}');
d('B3biii','Transform height into clearance','{(3-2-3)/2,3}','{-1, 3}','The relationship is H = 3 − D.');
d('B3cii','Approximate confidence interval for a proportion','round(0.4-invNorm(.975)*sqrt(.4*.6/25),3)',0.208);
d('B3ciii','Sample size to halve an interval width','25*2^2','100');

export default checks;

const checks = [];
const item = (year, question, topic, expressions = [], notes) => checks.push({
  year, question, topic,
  checks: expressions.map(([source, expected, settings]) => ({ source, expected, ...(settings ? { settings } : {}) })),
  ...(notes ? { notes } : {}),
});
const y20 = (question, topic, expressions, notes) => item(2020, question, topic, expressions, notes);
const y21 = (question, topic, expressions, notes) => item(2021, question, topic, expressions, notes);

y20('A1', 'Lookup composition', [['define f(x)=piecewise(4,x=-1,5,x=2):define g(x)=piecewise(2,x=-1,7,x=2,6,x=4):g(f(-1))','6']]);
y20('A2', 'Remainder theorem with a parameter', [['solve((-2)^3-2*a*(-2)^2-2-1=5,a)','a=-2']]);
y20('A3', 'Antiderivative with an initial condition', [['d(2*sqrt(2*x-3)-2,x)|x=6',2/3], ['2*sqrt(2*6-3)-2','4']], 'Check the initial value and derivative of the candidate.');
y20('A4', 'Periodic solutions of a shifted cosine', [['solve(2*cos(2*x-pi/3)+1=0,x)|0≤x<pi','x=(1/2)*pi or x=(5/6)*pi']], 'A single period verifies the offsets; the global answer repeats them.');
y20('A5', 'Rational asymptotes', [['solve(5-x=0,x)','x=5'], ['3/(-1)','-3']], 'The denominator zero and leading-coefficient ratio give the asymptotes.');
y20('A6', 'Graph of an antiderivative', [], 'Select the diagram whose turning points and monotonic intervals match the supplied derivative.');
y20('A7', 'Chain rule for a nested unspecified function', [['define g(z)=z^2+1:d(exp(g(x^2)),x)|x=1',4*Math.E**2]], 'Representative differentiable inner rule checks the chain-rule factors.');
y20('A8', 'Binomial upper tail from a mean', [['round(binomCdf(25,1.4/25,4,25),3)',0.048]]);
y20('A9', 'Horizontal substitution in a definite integral', [['define f(t)=5/4:integral(f(2*(x+2)),x,0,2)','5/2']], 'Check the substitution with a representative integrand; the changed differential gives the factor 1/2.');
y20('A10', 'Integer levels of a logarithm', [['seq(2^k-1,k,1,4)','{1, 3, 7, 15}'], ['solve(log(n+1,2)=3,n)','n=7']], 'A representative integer level tests the inverse operation.');
y20('A11', 'Normal scale inferred from a standardised score', [['solve((259-250)/s=3/2,s)','s=6']]);
y20('A12', 'Cosine phase and clock-hand radius', [['define h(t)=15+10*cos(pi*t/30):{h(0),h(30),h(60)}','{25, 5, 25}']]);
y20('A13', 'Scale and translate a cosine graph', [['[1/2,0;0,1]*[0;1]+[-2;0]','[-2; 1]'], ['cos(2*(-2)+4)','1']], 'Check the matrix at a known peak.');
y20('A14', 'Scale of a normal distribution with constrained mean', [['round(5.2/(2+invNorm(.1)),3)',7.238]]);
y20('A15', 'Mean value from signed trapezoids', [['(((2-1)/2)*2+((-1+1)/2))/3','1/3']], 'Scale the supplied piecewise graph using a=1.');
y20('A16', 'Optimise area of a triangle under a parabola', [['define a(m)=m*(9-m^2)/2:a(nfMax(a(m),m,0,3))',3*Math.sqrt(3)]]);
y20('A17', 'Largest tangent intercept of a logarithm', [['tangentLine(-ln(x+2),x,0)|x=0',-Math.log(2)]], 'Use intercept c(a)=-ln(a+2)+a/(a+2); its derivative changes from positive to negative at 0.');
y20('A18', 'Closed endpoints of reciprocal range', [['{3/(-3)+5,3/3+5}','{4, 6}']], 'Check endpoints at a representative scale and displacement; the pole gives the unbounded directions.');
y20('A19', 'Complement reflected binomial variable', [['round(binomPdf(20,5/6,16)-binomPdf(20,1/6,4),12)',0]]);
y20('A20', 'Choose a logarithmic domain to obtain a range', [['{log(cos(2*pi),2),log(cos(2*pi*7/6),2)}','{0, -1}']], 'Use a full-period frequency compatible with integer shifts; cosine is monotone on the chosen interval.');

const quartic = '(x^2-4)^2/4';
const river = '20*cos(pi*x/100)+40';
const curve = '2*x*exp(1-x^2)';
y20('B1ci', 'Differentiate the quartic', [['d('+quartic+',x)|x=1','-3']]);
y20('B1cii', 'Minimum gradient of a quartic', [['define g(x)=x^3-4*x:g(nfMin(g(x),x,0,2))',-16/(3*Math.sqrt(3))]]);
y20('B1d', 'Reflect and translate to a second curve', [['{'+quartic+'|x=0,(2-('+quartic+'))|x=0}','{4, -2}']], 'The mapping is ordinate reflection followed by vertical translation.');
y20('B1ei', 'Four intersections of a quartic and its reflection', [['solve(x^2=2,x)', 'x=-sqrt(2) or x=sqrt(2)'], ['solve(x^2=6,x)', 'x=-sqrt(6) or x=sqrt(6)']], 'Split the quartic into two quadratics to keep the four exact surds.');
y20('B1eii', 'Set up signed area bounded by intersecting curves', [], 'Choose the positive difference on one lobe and double it by symmetry.');
y20('B1eiii', 'Integrate two bounded lobes', [['round(2*integral(2-2*('+quartic+'),x,sqrt(2),sqrt(6)),2)',2.72]]);
y20('B1f', 'Distance-band endpoints for a quartic', [['round(sqrt(4-2*sqrt(2)),2)',1.08], ['round(sqrt(4+2*sqrt(2)),2)',2.61]], 'Reduce the distance bound to 0≤f(x)≤2 before taking square roots and reflecting intervals.');
y20('B2c', 'Distance from a swimmer to a sinusoidal bank', [['define distance(x)=sqrt((x-50)^2+('+river+'-30)^2):round(distance(nfMin(distance(x),x,0,200)),1)',8.5]]);
y20('B3c', 'Find two means giving the same interval probability', [['round(nSolve(normCdf(-4.5,0.5,k,4)=normCdf(-3,2,0,4),k,-4,-2),1)',-2.5], ['round(nSolve(normCdf(-4.5,0.5,k,4)=normCdf(-3,2,0,4),k,-2,0),1)',-1.5]], 'Search on both sides of the midpoint; the interval probability is unchanged when the mean is reflected about it.');
y20('B3ei', 'Complement probability as a sequence', [['define p(n)=1-(17/20)^n:p(2)','111/400']], 'Checks the formula for a representative trial count.');
y20('B4b', 'Obtuse tangent angle', [['round(180+arctan(-2),0)',117,{angle:'degree'}]]);
y20('B4c', 'Parameterized tangent gradient', [['d('+curve+',x)|x=1','-2'], ['d('+curve+',x)|x=0',2*Math.E]], 'Two point checks of the symbolic derivative.');
y20('B4di', 'Perpendicular tangent location', [['round(nSolve(d('+curve+',x)=1/2,x,0,1),3)',0.655]]);
y20('B4dii', 'Intersection of perpendicular tangents', [['define f(x)='+curve+':nSolve(d(f(x),x)=1/2,x,0,1)→p:round((f(p)-p/2-4)/(-5/2),2)',0.8], ['define f(x)='+curve+':nSolve(d(f(x),x)=1/2,x,0,1)→p:round(4-2*(f(p)-p/2-4)/(-5/2),2)',2.39]]);
y20('B4ei', 'First secant segment slope', [['define f(x)='+curve+':(f(1)-f(0))/1','2']], 'Fixed-endpoint check for line through the origin.');
y20('B4eii', 'Second secant segment equation', [['define f(x)='+curve+':define line(x)=f(1)+(x-1)*(f(3)-f(1))/2:line(3)-f(3)',0]], 'Check the constructed line at the right endpoint.');
y20('B4eiii', 'Split area equally between two secants', [['define f(x)='+curve+':round(nSolve(integral(f(x),x,0,n)-n*f(n)/2=(3-n)*(f(n)+f(3))/2-integral(f(x),x,n,3),n,1,2),3)',1.088]]);
y20('B5b', 'Exclude horizontal tangents from the intercept formula', [['solve(3*a^2-1=0,a)','a=-sqrt(1/3) or a=sqrt(1/3)']]);
y20('B5c', 'Horizontal tangents at the excluded contacts', [['d(x^3-x,x)|x=1/sqrt(3)',0]]);
y20('B5di', 'Three contacts with the same tangent intercept', [['round(nSolve(2*a^3=1.1*(3*a^2-1),a,-1,0),4)',-0.5052], ['round(nSolve(2*a^3=1.1*(3*a^2-1),a,0,1),4)',0.8084], ['round(nSolve(2*a^3=1.1*(3*a^2-1),a,1,2),4)',1.3468]]);
y20('B5dii', 'Rational interval with excluded poles', [
  ['solve(1<=2*a^3/(3*a^2-1)<1.1,a)', 'a>-0.50517315119 and a≤-0.5 or a>0.808407795308 and a<1.34676535588'],
  ['solve(2*a^3-3*a^2+1=0,a)', 'a=-1/2 or a=1'],
], 'Use automatic calculation mode for the irrational endpoint approximations.');
y20('B5e', 'Parallel tangents at opposite contacts', [['solve(5*a^2=1,a)','a=-sqrt(1/5) or a=sqrt(1/5)']], 'Use b=-a, cancel the nonzero a and check the original denominator.');
y20('B5f', 'Odd polynomial identity', [['expand((-x)^3+3*(-x)+(x^3+3*x),x)','0']], 'Checks a representative coefficient; parity of each monomial proves the general claim.');
y20('B5g', 'Coefficient range for a mirrored intercept', [['solve(w=-5*t^2,w)','w=-5*t^2']], 'Because t is positive, the parameter w=-5t² takes precisely the negative values.');
y20('B5h', 'Effect of horizontal translation on paired slopes', [], 'Reason about the symmetry axis of the derivative after the affine transformation.');

y21('A1', 'Period of tangent under rescaling', [['pi/(pi/2)',2]]);
y21('A2', 'Combine logarithms on a positive domain', [['ln(3)+ln(6)-ln(18)',0]], 'A numerical check of the product identity; the domain restriction is part of the proof.');
y21('A3', 'Sampling confidence interval from a proportion', [['round(0.125-invNorm(0.975)*sqrt(0.125*0.875/48),4)',0.0314], ['round(0.125+invNorm(0.975)*sqrt(0.125*0.875/48),4)',0.2186]]);
y21('A4', 'Maximum at a closed domain endpoint', [['define h(x)=(x-2)*exp(x):h(nfMax(h(x),x,0,2))','0']]);
y21('A5', 'Parity and functional identities', [['define f(x)=x:{f(2)=f(-2),-f(2)=f(-2),f(2)=-f(2),f(2)^2=f(2^2)}','{false, true, false, true}']], 'Counterexamples distinguish false identities; the true ones can be proved by substitution of the rule.');
y21('A6', 'Binomial point probability', [['round(binomPdf(10,0.25,4),4)',0.146]]);
y21('A7', 'Unknown parameter from tangent through the origin', [['solve(tangentLine(x^3-a*x^2+1,x,1)|x=0,a)','a=1']]);
y21('A8', 'Derivative graph matching', [], 'Read the increasing, decreasing and stationary portions from the supplied diagram.');
y21('A9', 'Range of a composite restricted parabola', [['define h(x)=(x+2)^2-4:{h(-2),h(-5)}','{-4, 5}']], 'The vertex and included endpoint determine range.');
y21('A10', 'Intersect square-root domains', [['solve(x+2≥0 and 1-2*x≥0,x)','x≥-2 and x≤1/2']]);
y21('A11', 'Definite integral linearity', [['expand(integral(3*x+2,x,0,a)-3*integral(x,x,0,a),a)','2*a']], 'Test the additive constant with a representative integrand; the remaining term scales by three.');
y21('A12', 'Minimum sample size for a strict spread bound', [['floor((3/5)*(2/5)/(8/100)^2)+1','38']]);
y21('A13', 'Average growth rate under monthly compounding', [['round((2500*1.004^12-2500)/12,2)',10.22]], 'Compare the rounded result with the listed rates.');
y21('A14', 'Equal integral means for rescaled sine and cosine', [['integral(cos(x/2-pi/2),x,0,pi)-integral(sin(x),x,0,pi)',0]], 'Check the proposed frequency over the common interval.');
y21('A15', 'Conditional probability from fair coin counts', [['binomPdf(4,1/2,2)/(1-binomPdf(4,1/2,0))',0.4]]);
y21('A16', 'Exact trigonometric values in the fourth quadrant', [['-sqrt(1-(3/5)^2)+sqrt(1-25/169)','8/65']]);
y21('A17', 'Smallest binomial trial count', [['binomCdf(16,.1,2,16)<.5 and binomCdf(17,.1,2,17)≥.5','true']]);
const shiftedCubic = '(2*(x+3/2)-1)*(2*(x+3/2)+1)*(3*(x+3/2)-1)-x*ln(-x)';
y21('A18', 'Maximum intersection count in a family of graphs', [
  ['round(nSolve('+shiftedCubic+'=0,x,-2.5,-2),3)',-2.124],
  ['round(nSolve('+shiftedCubic+'=0,x,-1.2,-1.04),3)',-1.073],
  ['round(nSolve('+shiftedCubic+'=0,x,-1.04,-.9),3)',-1],
], 'A shift of -3/2 exhibits three distinct intersections. The third derivative of cubic minus x·ln(-x) is 72+1/x², so Rolle’s theorem excludes four.');
y21('A19', 'Differentiability at a piecewise join', [['{4*0+1,(2*0+1)^2,d(4*x+1,x)|x=0,d((2*x+1)^2,x)|x=0}','{1, 1, 4, 4}']]);
y21('A20', 'Independent union via complement', [['expand(1-p*(1-p^2),p)','p^3-p+1']]);

const expGroup = 'exp(-2*x)-2*exp(-x)+1';
const density21 = 'piecewise(x/500,x<20,(50-x)/750)';
y21('B1d', 'Maximum volume at the critical point', [['define v(x)=2*x*(25-2*x)*(25-x):v(nfMax(v(x),x,0,25/2))',2*25**3*(3-Math.sqrt(3))/6*(1-2*(3-Math.sqrt(3))/6)*(1-(3-Math.sqrt(3))/6)]], 'Completes the maximum-height check with the maximum volume.');
y21('B1fii', 'Maximum volume for a variable sheet size', [['define v(x)=2*x*(6-2*x)*(6-x):v(nfMax(v(x),x,0,3))',24*Math.sqrt(3)]], 'Use similarity for cubic scaling; this fixes the coefficient at h=6.');
y21('B2d', 'Right-endpoint rectangles from a supplied graph', [['6+2-4-6','-2']], 'Heights must be read from the supplied diagram.');
y21('B2f', 'Parameter produces the same unsigned area in separate regimes', [['integral(sqrt(x)-x^2,x,0,1)','1/3'], ['round(nSolve((2/3)*a^(3/2)-a^4/3=1/3,a,.5,.9),2)',0.77], ['round(nSolve(2/(3*a)-(2/3)*a^(3/2)+a^4/3=1/3,a,1.1,1.5),2)',1.13]], 'Split the area where the square-root curve crosses the parameterised quadratic.');
y21('B3c', 'Check that a function need not be one-to-one', [['(exp(-2*x)-2*exp(-x)+1)|x=-ln(3/2)',0.25], ['(exp(-2*x)-2*exp(-x)+1)|x=ln(2)',0.25]], 'Distinct inputs give the same output.');
y21('B3d', 'Derivative of a sum of exponentials', [['d('+expGroup+',x)|x=ln(2)',0.5]], 'Numerical evaluation checks the derivative expression.');
y21('B3e', 'Two tangent slopes with a prescribed angle to a line', [['round(nSolve(d('+expGroup+',x)=tan(7*pi/12),x,-1,-.2),2)',-0.67], ['round(nSolve(d('+expGroup+',x)=tan(-pi/12),x,-.2,0),2)',-0.11]]);
y21('B3f', 'Intersection and area bounded by an exponential and a line', [['round(nSolve('+expGroup+'=x+2,x,-2,0),3)',-0.75], ['nSolve('+expGroup+'=x+2,x,-2,0)→r:round(integral(x+2,x,-2,r)+integral('+expGroup+',x,r,0),3)',1.038]]);
y21('B4c', 'Mean of a sample proportion', [['25*.08/25',0.08]], 'Mean equals the population proportion.');
y21('B4g', 'Standard deviation from two density moments', [['define f(x)='+density21+':round(sqrt(integral(x^2*f(x),x,0,20)+integral(x^2*f(x),x,20,50)-(integral(x*f(x),x,0,20)+integral(x*f(x),x,20,50))^2),1)',10.3]]);
y21('B4h', 'Rescale a piecewise density and its median', [['(50-sqrt(750))/30',0.7537957374913898], ['30/(50-sqrt(750))',1.326619335004428]], 'Divide or multiply by the same positive horizontal scale to preserve unit area.');
y21('B5a', 'Fundamental period of two sinusoids', [['2*pi/(1/2)','4*pi']], 'The cosine period divides the sine period.');
y21('B5b', 'Minimum of a two-frequency wave', [['define f(x)=sin(x/2)+cos(2*x):round(f(nfMin(f(x),x,2*pi,4*pi)),3)',-1.722]]);
y21('B5c', 'Smallest positive reflection displacement', [['sin(pi/2)+cos(2*pi)','2']], 'The first reflection axis is at x=π, so h=2π.');
y21('B5d', 'Match the shared frequency parameter', [['solve(1/a=1/2,a)','a=2']]);
y21('B5ei', 'Antiderivative of a parameterised sine-cosine sum', [['d(-3*cos(x/3)+sin(3*x)/3,x)|x=0','1']], 'Check one representative scale and frequency after applying the chain rule.');
y21('B5eii', 'Equal signed areas over a common period', [['integral(sin(x/3)+cos(3*x),x,0,6*pi)',0]], 'A fixed positive integer checks periodic cancellation; the general claim follows from full cycles.');
y21('B5f', 'Amplitude bounds under a sum', [['{(-1)+(-1),1+1}','{-2, 2}']], 'Each term independently lies in [-1,1].');
y21('B5g', 'Best minimum over positive integer parameters', [['define f(x)=sin(x)+cos(x):f(nfMin(f(x),x,0,2*pi))',-Math.sqrt(2)]], 'Numerically checks the extremum for a=1; comparison with other integer parameters requires an argument.');

export default checks;

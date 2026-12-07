// Mathematical workflows derived from VCAA Mathematical Methods Exam 2 (2024).
const rows = [];
const expression = (source, expected) => ({ source, expected,
  ...(typeof expected === 'number' ? { approximate: true } : {}) });
const record = (question, topic, checks, notes) => rows.push({
  year: 2024, question, topic, checks, ...(notes ? { notes } : {}),
});
const check = (question, topic, source, expected, notes) => record(question, topic, [expression(source, expected)], notes);
const reasoning = (question, topic, notes) => record(question, topic, [], notes);

record('A1', 'Logarithmic vertical asymptote', [
  expression('domain(ln(x+1)-3,x)', 'x>-1'),
  expression('limit(ln(x+1)-3,x,-1,1)', '-∞'),
  expression('limit(ln(x+1)-3,x,-1,-1)', 'undef'),
]);
check('A2', 'Recover a function value from its derivative', '5+integral(x^3-x,x,0,2)', '7');
check('A3', 'Conditional discrete probability', '(5+3)/(5+3+2)', '4/5');
check('A4', 'Definite-integral additivity', '2*(3-(-5))', '16');
record('A5', 'Range of an exponential composition', [
  expression('fMax(e^(-x^2+4*x),x,1,∞)', 'x=2'),
  expression('e^(-(2^2-4*2))', 'e^4'),
], 'The inner quadratic has minimum −4. The outer exponential decreases, giving the maximum and the unattained limit 0.');
check('A6', 'Inverse of a rational function', 'solve(2*x+1=y*(3-x),x)', '2≠-y and x=(3*y-1)/(2--y) or 2=-y and 3*y=1',
  'Multiply through by the denominator first. The singular candidate y=−2 fails its consistency check.');
check('A7', 'Minimum binomial trial count', 'floor(ln(1.0/20)/ln(5.0/6))+1', '17');
check('A8', 'Common function value from a table', '{0,4,5}-{3,4,-5}', '{-3, 0, 10}',
  'The second entry of the difference is zero.');
check('A9', 'Conditional probability from two groups', '(.45*.30)/(.45*.30+.55*.60)', 9/31);
reasoning('A10', 'Invertibility from derivative sign changes', 'Continuity and opposite derivative signs imply the function cannot be strictly monotone.');
check('A11', 'Hypergeometric selection', 'nCr(7,2)*nCr(5,1)/nCr(12,3)', '21/44');
reasoning('A12', 'Identify a horizontal graph transformation', 'Match each pictured landmark after rescaling and translating its abscissa.');
record('A13', 'Minimum of a transformed rational function', [
  expression('solve(d(x/6+6/x-1,x)=0,x)|0<x<=12', 'x=6'),
  expression('(x/6+6/x-1)|x=6', '1'),
]);
check('A14', 'Integrate the two pieces of a normalized density', 'integral(x/6+1/2,x,-3,0)+integral(-x/2+1/2,x,0,1/2)', '15/16',
  'Normalize the density first to obtain k=1/2.');
check('A15', 'Inflection of a translated tangent', 'solve(tan(pi*(x-1/4))=0,x)|0<=x<=1', 'x=1/4',
  'The point repeats every unit and the ordinate is 2.');
check('A16', 'Chain rule for square-root composition', '15/(2*sqrt(25))', '3/2');
check('A17', 'Roots used by a descending loop', 'zeros(x^3-2*x^2-9*x+18,x)', '{-3, 2, 3}',
  'The loop tests positive before negative and visits magnitudes in descending order.');
check('A18', 'Maximize the trapezium area', 'solve(d(4*x^2*(100-x^2),x)=0,x)|0<x<10', 'x=5*sqrt(2)',
  'The area is nonnegative, so maximizing its square keeps the exact result.');
check('A19', 'Normal model from symmetric quantiles', 'normCdf(-infinity,12,14,4/invNorm(0.8))', 0.336946689223983);
check('A20', 'Definite integral over two periods', '2*(2*k)', '4*k');
check('B1a', 'Zeros of a factored symbolic quartic',
  'solve((x+1)*(x+a)*(x-2)*(x-2*a)=0,x)', 'x=-1 or x=-a or x=2 or x=2*a');
record('B1bi', 'Parameters making three distinct intercepts', [
  expression('solve(-a=2,a)', 'a=-2'), expression('solve(2*a=-1,a)', 'a=-1/2'),
  expression('solve(-a=2*a,a)', 'a=0'),
], 'Compare all pairs of intercepts. At a=1, two pairs merge, leaving only two distinct intercepts.');
check('B1bii', 'Parameters keeping four distinct intercepts',
  'solve(a!=-2 and a!=-1/2 and a!=0 and a!=1,a)', 'a<-2 or a>-2 and a<-1/2 or a>-1/2 and a<0 or a>0 and a<1 or a>1');
check('B1ci', 'Derivative of a quartic', 'expand(d((x+1)^2*(x-2)^2,x),x)', '4*x^3-6*x^2-6*x+4');
record('B1cii', 'Interior local maximum between two minima', [
  expression('d((x+1)^2*(x-2)^2,x)|x=1/2','0'),
  expression('d((x+1)^2*(x-2)^2,x,2)|x=1/2','-9'),
  expression('(x+1)^2*(x-2)^2|x=1/2','81/16'),
]);
check('B1ciii', 'Positive quartic derivative intervals', 'solve(d((x+1)^2*(x-2)^2,x)>0,x)', 'x>-1 and x<1/2 or x>2');
check('B1civ', 'Intersection ordinate for symmetric tangents',
  'tangentLine((x+1)^2*(x-2)^2,x,(1+sqrt(3))/2)|x=1/2', 27/4,
  'Symmetry fixes the abscissa to 1/2; this check evaluates one tangent there.');
check('B1di', 'Translate one quartic maximum onto another', '81/16-4', '17/16',
  'The maxima are at x=0 and x=1/2, so the horizontal translation is 1/2 unit.');
check('B1dii', 'Align two quartic minimum locations', '((3/sqrt(10))*sqrt(5/2)+1/2)', 2,
  'Move the other minimum to −1 by symmetry. The vertical translation is 9/4.');
record('B2a', 'Derivative of a piecewise temperature model', [
  expression('d(piecewise(12+30*t,t<1/3,22),t)', 'piecewise(30, t<1/3, undef, t=1/3, 0)'),
  expression('d(piecewise(12+30*t,t<1/3,22),t)|t=1/3', 'undef'),
]);
check('B2b', 'Average temperature change per hour', '(22-12)/(1/2)', '20');
record('B2ci', 'Derivative of an exponential temperature model', [
  expression('d(22-10*e^(-6*t),t)|t=0', '60'),
  expression('d(22-10*e^(-6*t),t)|t=ln(2)/6', 30),
], 'The derivative is 60e^(−6t).');
check('B2cii', 'Time of a given instantaneous rate', 'nSolve(d(22-10*e^(-6*t),t)=10,t,0,1)', Math.log(6)/6);
check('B2d', 'Intersection of piecewise and exponential models',
  'nSolve(piecewise(12+30*t,t<=1/3,22)=22-10*e^(-6*t),t,0.01,1)', 0.265604043340007);
check('B2e', 'Maximize the absolute temperature difference',
  'nfMax(abs(piecewise(12+30*t,t<=1/3,22)-22+10*e^(-6*t)),t,0,1)', Math.log(2)/6);
check('B2fi', 'Continuity at a power-model join', '(3/2-3/10)/e^(-4)', (6/5)*Math.exp(4));
check('B2fii', 'Energy threshold on the constant branch', '(1/2)/(3/2)', '1/3');
check('B2fiii', 'Energy threshold on the exponential branch',
  'nSolve(3/5+3/10*(t-2/5)+3/25*(1-e^(4-10*t))=1,t,2/5,2)', 1.3333686916245);
check('B3ai', 'Fit a cubic from two stationary points',
  'linSolve(system(8*a+4*b+2*c+d=2500,1331*a+121*b+11*c+d=4400,12*a+4*b+c=0,363*a+22*b+c=0),{a,b,c,d})',
  '{-3800/729, 24700/243, -83600/243, 2058100/729}');
check('B3aii', 'Translation aligning two model maxima', '{23-11,4750-4400}', '{12, 350}');
check('B3bi', 'Endpoint of the yearly trigonometric model',
  '(3000+30*t+700*cos(pi*t/6)+400*cos(pi*t/3))|t=36', '5180', 'Graph the rule over the stated interval and label the endpoint.');
check('B3bii', 'Annual increase after the periodic terms recur', '30*12', '360');
check('B3biii', 'Differentiate a sum of periodic and linear terms',
  'd(3000+30*t+700*cos(pi*t/6)+400*cos(pi*t/3),t)|t=3', 30-700*Math.PI/6,
  'Checking at t=3 keeps the derivative oracle independent of the engine formatter.');
record('B3biv', 'Maximum instantaneous increase in one period', [
  expression('round(nfMax(30-700*pi/6*sin(pi*t/6)-400*pi/3*sin(pi*t/3),t,0,12),1)', 10.2),
  expression('define rate(t)=30-700*pi/6*sin(pi*t/6)-400*pi/3*sin(pi*t/3):round(rate(nfMax(rate(t),t,0,12)),0)', 725),
], 'Repeat the maximizing time at 12-month offsets.');
check('B4a', 'Integrate a polynomial density above a threshold', 'integral(x^2*(30-x)/67500,x,23,30)', '63161/270000');
check('B4bi', 'Mean of a polynomial density', 'integral(x^3*(30-x)/67500,x,0,30)', '18');
check('B4bii', 'Compute standard deviation from a second moment', 'sqrt(integral(x^4*(30-x)/67500,x,0,30)-18^2)', '6');
check('B4biii', 'Conditional tail probability given above-mean mass',
  'integral(x^2*(30-x)/67500,x,23,30)/integral(x^2*(30-x)/67500,x,18,30)', '63161/141696');
check('B4ci', 'Two heavy items from the two-item group', 'round(.5*binomPdf(2,.234,2),3)', 0.027);
check('B4cii', 'Compute the three mixture probabilities',
  '{round(.1+.4*(1-.234)+.5*(1-.234)^2,3),round(.4*.234+.5*2*.234*(1-.234),3),round(.5*.234^2,3)}',
  '{0.7, 0.273, 0.027}');
check('B4di', 'Binomial probability that sample proportion exceeds a threshold',
  'round(1-binomCdf(35,.234,7),3)', 0.595);
check('B4dii', 'Exact binomial probability within one standard deviation',
  'binomCdf(35,.234,6,10)', 0.683882311144759, 'Convert the proportion bounds to the integer counts 6 through 10.');
check('B4ei', 'Ninety-percent Wald confidence interval',
  '{round(.2-invNorm(.95)*sqrt(.2*.8/50),3),round(.2+invNorm(.95)*sqrt(.2*.8/50),3)}', '{0.107, 0.293}');
check('B4eii', 'Counts yielding a wider confidence interval', 'solve(x*(50-x)>10*40,x)', 'x>10 and x<40',
  'Taking integer counts gives 11 through 39.');
check('B5ai', 'First maximum of a composed sine', 'nSolve(sin(x)=pi/4,x,0,pi/2)', 0.903339110766513,
  'The ordinate at this maximum is 1.');
record('B5aii', 'Range endpoints of the first composition', [
  expression('sin(2*sin(arcsin(pi/4)))', 1), expression('sin(2*sin(pi+arcsin(pi/4)))', -1),
], 'Sine is bounded in [−1,1] and both endpoints are attained.');
check('B5bi', 'Derivative of the second composition at a point', 'd(sin(sin(2*x)),x)|x=0', '2',
  'The exact chain-rule derivative is 2cos(2x)cos(sin(2x)).');
record('B5bii', 'Show no zero of the inner cosine factor', [
  expression('solve(cos(u)=0,u)|-1<=u<=1','false'),
], 'The range of the nested sine is [−1,1], so the bounded cosine equation proves the claim.');
check('B5biii', 'Stationary points of the second composition', 'solve(cos(2*x)=0,x)|0<=x<=2*pi',
  'x=(1/4)*pi or x=(3/4)*pi or x=(5/4)*pi or x=(7/4)*pi');
record('B5biv', 'Range endpoints of the second composition', [
  expression('sin(sin(2*(pi/4)))', Math.sin(1)), expression('sin(sin(2*(3*pi/4)))', -Math.sin(1)),
], 'Sine is monotone on the inner range [−1,1].');
reasoning('B5ci', 'Set up one area integral using absolute value',
  'The written answer needs an integral of the absolute difference with the full interval as bounds.');
check('B5cii', 'Evaluate the full area between two compositions',
  'nInt(abs(sin(sin(2*x))-sin(2*sin(x))),x,0,2*pi)', 4.96911270328222);
check('B5d', 'Composition domain from positivity of the inner sine',
  'solve(sin(2*x)=0,x)|0<=x<=2*pi', 'x=0 or x=(1/2)*pi or x=pi or x=(3/2)*pi or x=2*pi',
  'Check signs between consecutive roots; the open intervals are (0,π/2) and (π,3π/2).');

export default rows;

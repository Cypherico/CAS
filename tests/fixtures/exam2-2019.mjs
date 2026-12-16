const check = (source, expected, settings) => ({ source, expected, ...(typeof expected === 'number' ? { approximate: true } : {}), ...(settings ? { settings } : {}) });
const questions = (year, rows) => rows.map(([question, topic, checks, notes]) => ({ year, question, topic, checks: checks ?? [], ...(notes ? { notes } : {}) }));
const wave = 'sin(pi*t/3)+sin(pi*t/6)';
const bump = 'x^2*exp(-x^2)';
const hill = '3*x*(x-30)^2/2000';
const life = '4*(5*x^3-x^4)/625';
const t19 = '1+2*a^3-3*a^2*x';
const area19 = '(80*a^6+8*a^3-9*a^2+2)/(12*a^2)';

const y2019 = questions(2019, [
  ['A1', 'Sine period and range', [check('2*pi/(2/5)', '5*pi'), check('{-3-2,3-2}', '{-5, 1}')]],
  ['A2', 'Discriminant parameter bound', [check('solve(2^2-4*(-k)>0,k)', 'k>-1')]],
  ['A3', 'Rational secant gradient', [check('((8-4)^(-1)-(6-4)^(-1))/(8-6)', '-1/8')], 'Factor the parameter out before taking the secant.'],
  ['A4', 'Definite integral with symbolic coefficients', [check('integral(a*sin(x)+b*cos(x),x,0,pi/6)', 'a*(-1/2)*sqrt(3)+b*(1/2)-a*-1'), check('2→a:4→b:integral(a*sin(x)+b*cos(x),x,0,pi/6)',4-Math.sqrt(3))]],
  ['A5', 'Antiderivative and initial condition', [check('integral(3*x^2-2*x,x)|x=4', 48)]],
  ['A6', 'Box volume optimisation', [check('nfMax(x*(80-2*x)*(50-2*x),x,0,25)', 10)]],
  ['A7', 'Discrete mean with normalisation', [check('(3+2*5+3*7)/(1+3+5+7)', '17/8')]],
  ['A8', 'Conditional binomial probability', [check('round(binomPdf(80,0.9,74)/binomCdf(80,0.9,70,80),4)', 0.1494)]],
  ['A9', 'Inverse affine coordinate map', [check('linSolve(system(a/2-1/2=0,-2*b-2=0),{a,b})', '{1, -1}')]],
  ['A10', 'Derivative sign for identity plus sine', [check('1+d(x+sin(x),x)|x=pi', 1)], 'Use cosine range to establish the sign globally.'],
  ['A11', 'Independence criterion', [], 'Identify equal conditional probabilities using independence.'],
  ['A12', 'Additivity and linearity of integration', [check('4-(-2)+integral(x,x,1,2)', '15/2')]],
  ['A13', 'Horizontal dilation and translation', [check('{2*(-2),7+5}', '{-4, 12}')]],
  ['A14', 'Normal standard deviation from percentile', [check('round((190-200)/invNorm(0.03),1)', 5.3)]],
  ['A15', 'Inverse-function derivative', [check('1/(d(x^2-4*x+2,x)|x=5)', '1/6')]],
  ['A16', 'Derivative graph matching', [], 'Diagram interpretation and qualitative gradient signs.'],
  ['A17', 'Sampling without replacement', [check('(nCr(3,2)+nCr(7,2))/nCr(10,2)', '8/15')], 'Representative coefficient check for a symbolic counting identity.'],
  ['A18', 'Piecewise density by geometry', [check('solve((a+1)/(1+a)=1,a)', 'a≠-1')], 'The graph must first be translated into triangle and trapezoid areas.'],
  ['A19', 'Bounded tangent solution family', [check('solve(tan(2*x)=1,x)|0<x<5*pi/4', 'x=(1/8)*pi or x=(5/8)*pi or x=(9/8)*pi')], 'Representative alpha checks the number, spacing and sum of branches.'],
  ['A20', 'Reciprocal logarithm identity', [check('log(8,2)+log(64,8)', 5)], 'Identity follows from changing the base.'],
  ['B1a', 'Differentiate Gaussian-weighted polynomial', [check('d('+bump+',x)|x=2', -12*Math.exp(-4))], 'Point check for the symbolic first derivative.'],
  ['B1bi', 'Classify a stationary point', [check('d('+bump+',x,2)|x=0', 2)]],
  ['B1bii', 'Find both global maximum locations and value', [check('solve(d('+bump+',x)=0,x)', 'x=-1 or x=0 or x=1'), check(bump+'|x=1', 1/Math.E)], 'Compare the function at the stationary points to identify the maxima.'],
  ['B1biii', 'Strict negativity under vertical translation', [
    check('define f(x)='+bump+':solve(d+f(1)=0,d)', 'd=-e^(-1)'),
  ], 'Use the global maximum from the preceding part. Strict negativity includes only d below the threshold.'],
  ['B1ci', 'Horizontal tangent at negative stationary point', [check('tangentLine('+bump+',x,-1)', 1/Math.E)]],
  ['B1cii', 'Area between curve and horizontal tangent', [check('round(integral(1/e-'+bump+',x,-1,1),4)', 0.3568)]],
  ['B1d', 'Nearest point on Gaussian-weighted curve', [check('round(nfMin(sqrt(m^2+(e-m^2*exp(-m^2))^2),m,0,1),3)', 0.783), check('define dist(m)=sqrt(m^2+(e-m^2*exp(-m^2))^2):round(dist(nfMin(dist(m),m,0,1)),3)', 2.511)]],
  ['B2a', 'Differentiate cubic hill model', [check('d('+hill+',x)|x=5', 0.5625)]],
  ['B2b', 'Decreasing gradient interval', [check('solve(d('+hill+',x,2)<0,x)', 'x<20')], 'Use the supplied model domain and include the endpoint of the decreasing interval.'],
  ['B2c', 'Vertical translation of polynomial', [check('expand('+hill+'+3,x)', '(3/2000)*x^3-(9/100)*x^2+(27/20)*x+3')]],
  ['B2d', 'Match derivative to average gradient', [check('('+hill+'|x=30)-('+hill+'|x=10)', -6), check('round(nSolve(d('+hill+',x)=-0.3,x,10,20),2)', 14.23), check('round(nSolve(d('+hill+',x)=-0.3,x,20,30),2)', 25.77)]],
  ['B2ei', 'Secant gradient from variable join', [check('define h(x)='+hill+'+3:(h(15)-10)/15', -31/240)], 'Numerical equivalence check for the variable secant formula.'],
  ['B2eii', 'Smooth join between line and curve', [check('define h(x)='+hill+'+3:round(nSolve((h(a)-10)/a=(d(h(x),x)|x=a),a,10,20),2)', 11.12), check('define h(x)='+hill+'+3:round(h(nSolve((h(a)-10)/a=(d(h(x),x)|x=a),a,10,20)),2)', 8.95)]],
  ['B2eiii', 'Slope at smooth join', [check('round(d('+hill+',x)|x=11.12,1)', -0.1)]],
  ['B3a', 'Period of two commensurate sinusoids', [check('2*pi/(pi/6)', 12)], 'Compare the two component periods to identify the fundamental period.'],
  ['B3b', 'Read initial zeros of two-tone signal', [check('('+wave+')|t=0', 0), check('('+wave+')|t=4', 0), check('('+wave+')|t=6', 0)], 'The exam supplies the graph; the checks confirm its initial zeros.'],
  ['B3c', 'Maximum of two-tone signal', [check('define wave(t)='+wave+':round(wave(nfMax(wave(t),t,0,6)),2)', 1.76)]],
  ['B3d', 'Unsigned area with a crossing', [check('integral('+wave+',t,0,4)-integral('+wave+',t,4,6)', 15/Math.PI)]],
  ['B3e', 'Reflection and phase translation', [], 'Match a transformed graph to the period and symmetry.'],
  ['B3f', 'Mean absolute signal strength', [check('2*(integral('+wave+',t,0,4)-integral('+wave+',t,4,6))/12', 5/(2*Math.PI))]],
  ['B4a', 'Mean of polynomial density', [check('integral(x*('+life+'),x,0,5)', '10/3')]],
  ['B4b', 'Expected count under a continuous density', [check('round(80*integral('+life+',x,2,5))', 73)]],
  ['B4c', 'Conditional probability from density integrals', [check('round(integral('+life+',x,4,5)/integral('+life+',x,2,5),4)', 0.2878)]],
  ['B4d', 'Normal interval probability', [check('round(normCdf(16,18,14.1,2.1),4)', 0.1512)]],
  ['B4e', 'Lower normal percentile', [check('round(invNorm(0.05,14.1,2.1),1)', 10.6)]],
  ['B4fi', 'Binomial upper tail', [check('round(binomCdf(36,0.0527,3,36),4)', 0.2947)]],
  ['B4fii', 'Integer cutoff for a binomial tail', [check('binomCdf(36,0.0527,6,36)>0.01 and binomCdf(36,0.0527,7,36)<0.01', 'true')]],
  ['B4fiii', 'Mean and standard deviation of a sample proportion', [check('round(sqrt(0.0527*(1-0.0527)/36),4)', 0.0372)]],
  ['B4fiv', 'Exact discrete probability inside proportion bounds', [check('round(binomCdf(36,0.0527,1,3),4)', 0.738)]],
  ['B4g', 'Recover sample size from confidence interval', [check('round(0.055*(1-0.055)*(1.96/0.0316)^2)', 200)]],
  ['B5a', 'Tangent at a variable contact point', [check('tangentLine(1-x^3,x,a)', '-3*a^2*(x-a)+1-a^3')]],
  ['B5b', 'Horizontal intercept of symbolic tangent', [check('solve(('+t19+')=0,x)|a=1/2', 'x=5/3')], 'Numerical parameter check of the general intercept.'],
  ['B5c', 'Second intersection with symbolic tangent', [check('expand((('+t19+')-(1-x^3)|x=-2*a),a)', '0')], 'Substitution needs symbolic expansion if simplification does not cancel the terms.'],
  ['B5d', 'Area as a function of the contact parameter', [check('('+area19+')|a=1/2', 2/3)], 'Evaluate the derived area rule at a representative parameter.'],
  ['B5e', 'Optimise an area function', [check('nfMin('+area19+',a,0.01,0.99)', Math.cbrt(0.1))], 'Numerical optimisation checks the exact cube-root result.'],
  ['B5f', 'Map an area optimum through an inverse reflection', [check('1-(root(1/10,3))^3', 0.9)]],
  ['B5g', 'Acute angle between tangent slopes', [check('arctan(1/3)', Math.atan(1/3))], 'Select the acute angle from the two line directions.'],
]);

export default y2019;

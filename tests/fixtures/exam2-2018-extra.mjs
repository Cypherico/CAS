// Standard 2018 VCAA Mathematical Methods Exam 2. These records supplement the shared fixtures.
const records = [];
function audit(question, topic, checks = [], notes) {
  records.push({
    year: 2018, question, topic,
    checks: checks.map(([source, expected, settings]) => ({ source, expected, ...(settings ? { settings } : {}) })),
    ...(notes ? { notes } : {}),
  });
}
audit('A1', 'Cosine period', [['2*pi/(2*pi/3)', 3]]);
audit('A2', 'Maximal domain with a rational pole', [['domain((2*x-5)/(x-1),x)', 'x≠1']]);
audit('A3', 'Range with a half-open interval', [['define f(x)=1/x:{f(2),f(5)}', '{1/2, 1/5}']],
  'The endpoint ordering follows from monotonicity. The example verifies the reciprocal values.');
audit('A4', 'Coordinate transformation', [['{3+1,2/2}', '{4, 1}']]);
audit('A5', 'Recover a stationary-point parameter', [['solve(2*(-2)-p/(-2)^2=0,p)', 'p=-16']]);
audit('A6', 'Compose functions after an argument shift', [['define f(x)=2*x:define g(x)=3*(x-2)+1:expand(f(g(x)),x)', '6*x-10']]);
audit('A7', 'Logarithmic inverse condition', [['solve(k*log(8,2)=1,k)', 'k=1/3']]);
audit('A8', 'Use additivity of definite integrals', [['12-(-6)', 18]]);
audit('A9', 'Tangent intercept for a logarithm', [['tangentLine(ln(2*x),x,1/2)|x=0', '-1']]);
audit('A10', 'Functional identity', [['define f(x)=x:f(x+f(x))-f(2*x)', '0']]);
audit('A11', 'Tangent asymptote and zero count', [['(3*pi/2)/(3*pi)', 0.5], ['solve(tan(x/2)=0,x)|0<x<3*pi', 'x=2*pi']],
  'Choose the phase of the asymptote so that exactly one zero lies before it.');
audit('A12', 'Discrete cumulative mass below the mean', [['1*(9/20)+2*(1/10)+3*(1/20)+6*(3/20)', '17/10'], ['1/4+9/20', '7/10']]);
audit('A13', 'Combine independent paths to one score', [['(4/6)*(3/5)+(2/6)*(2/5)', '8/15']]);
audit('A14', 'Solve independent event probabilities', [['solve(p+2*p-2*p^2=13/25,p)|0<p<1/2', 'p=1/5']]);
audit('A15', 'Equation for a continuous median', [['expand(48*(integral(x*(8-x^2)/12,x,0,m)-1/2),m)', '-m^4+16*m^2-24']],
  'This is equivalent to the sign-reversed equation in the choices.');
audit('A16', 'Right rectangles relative to an exact area', [['(pi/6)*(4+2+1)/integral(2*cos(2*x)+3,x,0,pi/2)', 7/9]]);
audit('A17', 'Closest vertex of a parameterized parabola', [['solve(d(b^2+(1-b^2)^2,b)=0,b)','b=(-1/2)*sqrt(2) or b=0 or b=(1/2)*sqrt(2)'],
  ['(1/2)+(1-1/2)^2','3/4']], 'The two nonzero stationary parameters minimize squared distance.');
audit('A18', 'Compare powers on either side of one', [], 'The required ordering of the exponents follows from monotonicity with respect to the exponent.');
audit('A19', 'Select integrals for a shaded area', [['cos(pi/6)-sin(pi/3)',0],['cos(pi*5/6)-sin(pi*5/3)',0]],
  'The boundaries agree with the intersections. Use the graph to choose the higher curve on each interval.');
audit('A20', 'Transform a density and its origin slope', [['(1/2)/(-2)*4', -1],['abs(-2)*(1/2)', 1]],
  'The reflection keeps the zero median. The two checks verify the slope and area factors.');

const quartic = '3*x^4+4*x^3-12*x^2';
const line = '80*x/9+41/27';
audit('B1d', 'Remaining tangent intersections', [['solve('+quartic+'='+line+',x)',
  'x=(-6-6*sqrt(42))/18 or x=-1/3 or x=(6*sqrt(42)-6)/18']],
  'The two outer roots are equivalent to (−1±√42)/3. The middle root is the given contact point.');
audit('B1e', 'Total area between a line and a quartic', [['nInt('+line+'-('+quartic+'),x,(-1-sqrt(42))/3,(-1+sqrt(42))/3)',784*Math.sqrt(42)/135]]);
audit('B1f', 'Recognize equal polynomials by coefficients', [['d(6*a*x^2-12*a*x+a^2,x)|x=0','-12*a']],
  'For identity the derivative difference must vanish at x=0. Substituting a=0 gives the same polynomial.');
audit('B1g', 'Factor the derivative and solve all real branches', [
  ['factor(12*x^3+12*x^2+12*(a-2)*x-12*a,x)', '12*(x-1)*(x^2+2*x+a)'],
  ['solve((x-1)*(x^2+2*x+a)=0,x)', 'x=1 or 1-a≥0 and (x=-1-sqrt(1-a) or x=sqrt(1-a)-1)'],
  ['solve((x-1)*(x^2+2*x+a)=0,x)|a=-3', 'x=-3 or x=1'],
  ['solve((x-1)*(x^2+2*x+a)=0,x)|a=1', 'x=-1 or x=1'],
  ['solve((x-1)*(x^2+2*x+a)=0,x)|a=2', 'x=1'],
], 'Factor first. The quadratic branch exists only when a≤1.');
audit('B1hi', 'Stationary-point count and coincident roots', [['solve(4-4*a<0,a)','a>1'],['solve(1+2*1+a=0,a)','a=-3']],
  'When a=-3, one quadratic root coincides with x=1 and the other is distinct. At a=1 the two quadratic roots coincide at x=-1, yielding two distinct stationary points.');
audit('B1hii', 'Minimum of a numerical quartic', [['3+4+6*(2-2)-12*2+2^2','-13']],
  'For a=2, x=1 is the only stationary point and the quartic opens upwards.');
audit('B1hiii', 'Parameter threshold for having no real zeros', [['solve(3+4+6*(a-2)-12*a+a^2>0 and a>1,a)','a>(6+2*sqrt(14))/2']],
  'Evaluate the minimum at x=1. The parameter constraint excludes the smaller branch.');

const drug = '(4500/7)*(exp(-t/5)-exp(-9*t/10))';
const model = 'define dose(t)='+drug+':';
audit('B2a', 'Maximize a difference of exponentials', [[model+'nfMax(dose(t),t,0,6)', 10*Math.log(4.5)/7]],
  'The numerical extremum verifies the exact logarithmic answer.');
audit('B2b', 'Average rate of a drug model', [[model+'round((dose(6)-dose(2))/4,1)',-33.5]]);
audit('B2c', 'Average value from definite integration', [[model+'round(nInt(dose(t),t,0,6)/6,0)',256]]);
audit('B2di', 'Combine a shifted dose model piecewise', [[model+'define total(t)=piecewise(dose(t),t<6,dose(t)+dose(t-6)):total(6)-dose(6)',0]],
  'The plotted model is continuous at the second dose. The sketch requires showing the two regimes.');
const total = model+'define total(t)=dose(t)+dose(t-6):';
audit('B2dii', 'Maximum after the second dose', [[total+'round(nfMax(total(t),t,6,12),2)',7.78],
  [total+'round(total(nfMax(total(t),t,6,12)),2)',455.82]], 'Compare with the single-dose maximum before t=6.');

const arch = '5*sin(pi*(x-40)/30)';
const pointX = 'nSolve(d('+arch+',x)=tan(pi/90),x,40,70)';
audit('B3a', 'Start of the third arch', [['70+5',75]]);
audit('B3b', 'Translate a restricted sine arch', [['75-40',35]], 'Use the shift of the graph and the endpoints together.');
audit('B3c', 'Net area after subtracting three arches', [['round(5*110-3*nInt(5*sin(pi*(x-5)/30),x,5,35),0)',264]]);
audit('B3d', 'Gradient from angle of elevation', [['round(tan(pi/90),3)',0.035]]);
audit('B3e', 'Point matching an inclined gradient', [['round('+pointX+',2)',54.36],
  [pointX+'→a:round(('+arch+')|x=a,2)',4.99]]);
audit('B3f', 'Perpendicular distance from a point to a line', [[pointX+'→a:round((5+a*tan(pi/90)-('+arch+'|x=a))/sqrt(1+tan(pi/90)^2),2)',1.91]],
  'Use the normal distance to the line for the supporting rod.');

audit('B5a', 'Parameter-dependent local maximum', [['solve(d((81/4)*u^2*(1-u),u)=0,u)','u=0 or u=2/3'],['(81*(2/3)^2*(1-2/3)/4)/a','3/a']],
  'Set u=x/a and use the positive scale to classify the nonzero critical point.');
audit('B5b', 'Intersections under a scaled coordinate', [['solve((81/4)*u^2*(1-u)=(9/2)*u,u)','u=0 or u=1/3 or u=2/3']],
  'Set u=x/a to derive all intersections without a parameterized polynomial root command.');
audit('B5c', 'Exact area between scaled curves', [['integral((9/2)*u-(81/4)*u^2*(1-u),u,0,1/3)+integral((81/4)*u^2*(1-u)-(9/2)*u,u,1/3,2/3)','1/8']],
  'Under u=x/a, the ordinate scale 1/a cancels the horizontal scale a.');
audit('B5d', 'Endpoint rectangle product', [['(2/3)*(81/4)*(2/3)^2*(1-2/3)','2']],
  'The product is independent of a after rescaling.');
audit('B5e', 'Area under an inverse curve', [['2-integral((81/4)*u^2*(1-u),u,0,2/3)','1']],
  'Subtract the original area from the endpoint rectangle.');
audit('B5f', 'Match a graph endpoint to its reflection', [['nSolve(2*a^2=9,a,0,10)',3*Math.sqrt(2)/2]],
  'Equate the positive horizontal and vertical endpoint values.');
audit('B5g', 'Area enclosed by a curve and its inverse', [['2*(nInt(x-x^2*(3*sqrt(2)/2-x),x,0,sqrt(2)/2)+nInt(x^2*(3*sqrt(2)/2-x)-x,x,sqrt(2)/2,sqrt(2)))',0.25]],
  'Reflection makes the area twice the sum of the two signed pieces to the diagonal.');

export default records;

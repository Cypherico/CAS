// Calculator checks and reasoning notes derived from VCAA Mathematical Methods Exam 2 (2022).
const rows = [];
const record = (question, topic, checks, notes) => rows.push({
  year: 2022, question, topic, checks, ...(notes ? { notes } : {}),
});
const check = (question, topic, source, expected, notes) => record(question, topic, [{ source, expected }], notes);
const reasoning = (question, topic, notes) => record(question, topic, [], notes);

check('A1', 'Period of a trig function', '2*pi/2', 'pi');
check('A2', 'Horizontal rational asymptote', 'limit(1/(x+3)^2+4,x,∞)', '4');
check('A3', 'Derivative of an exponential at a point', 'd(exp(3*x),x)|x=0', '3');
check('A4', 'Locate a tangent discontinuity', 'solve(cos(x/3)=0,x)|0<=x<=5', 'x=(3/2)*pi');
check('A5', 'Endpoint of an injective branch', 'solve(d(x^2+3*x-10,x)=0,x)', 'x=-3/2');
check('A6', 'A square root gives the nonnegative branch', 'sqrt((-2)^2)', '2', 'A negative input distinguishes the inverse restrictions.');
reasoning('A7', 'Match a gradient graph', 'Use the sign of the slope and the zero slopes in the supplied graph.');
check('A8', 'Integral difference', '10-(-4)', '14');
check('A9', 'Distance formula on a ray', 'sqrt(2^2+2*2+1)', '3', 'Use the squared coordinate differences and the positive distance. The test uses x=2.');
check('A10', 'Confidence interval for a proportion', 'm:=invNorm(.975)*sqrt(.55*.45/1000):{round(100*(.55-m),1),round(100*(.55+m),1)}', '{51.9, 58.1}');
check('A11', 'Check a trig antiderivative', 'approx(d(x*sin(x)+cos(x),x)|x=1/2)', .5*Math.cos(.5));
check('A12', 'Sampling without replacement', '2*(3/5)*(2/4)', '3/5', 'Apply the two possible orders to the proposed count of two black balls.');
check('A13', 'Sign chart for a rational inequality', 'solve((x+2)/(x-2)>0,x)', 'x<-2 or x>2', 'Numeric specialization of the parameterized inequality.');
check('A14', 'Expectation from a density on a half-line', 'nInt((2/9)*x^2*exp(-x^2/9),x,0,∞)', 3*Math.sqrt(Math.PI)/2);
check('A15', 'Real square-root domain', 'domain(sqrt(x^2-2*x-3),x)', 'x≤-1 or x≥3');
check('A16', 'Cubic coefficients from stationary points and a value', 'linSolve(system(9-6*m+n=0,1+2*m+n=0,9+9*m+3*n+p=4),{m,n,p})', '{1, -3, -5}');
reasoning('A17', 'Infer injectivity from supplied conditions', 'Compare the derivative signs and use the domain conditions to judge whether the function can be one-to-one.');
check('A18', 'Conditional binomial tail', 'round(binomCdf(20,.88,16,20)/binomCdf(20,.88,12,20),4)', .9175);
check('A19', 'Maximize open-box volume', 'nfMax(x*(10-2*x)*(20-2*x),x,0,5)', (30-Math.sqrt(300))/6, 'Positive sample dimensions check the symbolic stationary-point formula.');
record('A20', 'Convert an angular bound into a normal probability', [{
  source: 'round(normCdf(arcsin(.8)/2,90-arcsin(.8)/2,42,8),3)', expected: .969, settings: { angle: 'degree' },
}], 'Restrict the sine inequality to the physical angle range.');

check('B1di', 'Normal line through the point of tangency', 'expand(normalLine(x^2/12,x,-12),x)', '(1/2)*x+18');
check('B1dii', 'Area between the normal and the parabola', 'integral(x/2+18-x^2/12,x,-12,18)', '375', 'Use the second intersection at x=18.');
check('B1e', 'Minimize the area determined by a normal', 'fMin(2*b+8*2^4/b,b,1,24)', 'b=8',
  'The area is proportional to the cube of the chord width. The specialization a=2 checks b=2a².');

const rabbit = '1700*sin(pi*t/80)+2500';
const fox = '900*sin(pi*(t-60)/80)+1600';
const damped = '1700*exp(-.003*t)*sin(pi*t/80)+2500';
check('B2b', 'Find the fox model amplitude and midline', 'linSolve(system(-a+b=700,a+b=2500),{a,b})', '{900, 1600}', 'Obtain the extrema from the graph.');
check('B2c', 'Maximize the combined population', 'define h(t)='+rabbit+'+'+fox+':round(h(nfMax(h(t),t,0,160)),0)', 5339);
check('B2d', 'Interval between combined population maxima', '2*pi/(pi/80)', '160', 'Both sinusoids have the same angular frequency, and their sum has nonzero amplitude.');
check('B2e', 'Average combined population with a revised period', 'round(nInt('+rabbit+'+900*sin(pi*(t-60)/90)+1600,t,0,300)/300,0)', 4142);
check('B2f', 'Average change between damped maxima', 'define s(t)='+damped+':u:=nfMax(s(t),t,0,80):round((s(u+160)-s(u))/160,1)', -3.6);
check('B2g', 'Find the greatest positive rate after week 40', 'define s(t)='+damped+':round(nfMax(d(s(t),t),t,40,200),0)', 156,
  'Subsequent cycles are reduced by exponential damping.');
check('B2h', 'Limit of a damped population', 'limit('+damped+',t,∞)', '2500');

check('B3bi', 'A density integrates to one', 'integral((-4/5)*h^2+(17/5)*h-167/60,h,3/2,3)', '1',
  'This checks the coefficient equation once the coefficients are determined.');
reasoning('B3ci', 'Decide whether a sample proportion is discrete', 'Its numerator is an integer count and the sample size is fixed.');

const logRatio = 'ln(x+1/2)-ln(1/2-x)';
record('B4a', 'Range of an increasing log ratio', [
  { source: 'limit('+logRatio+',x,-1/2,1)', expected: '-∞' },
  { source: 'limit('+logRatio+',x,1/2,-1)', expected: '∞' },
], 'The function is continuous and strictly increasing between these two bounds.');
check('B4bi', 'Gradient at the origin', 'd('+logRatio+',x)|x=0', '4');
check('B4bii', 'Determine the increasing interval', 'solve(d('+logRatio+',x)>0,x)', 'x>-1/2 and x<1/2');
check('B4c', 'Check odd symmetry of a log ratio', 'define f(x)='+logRatio+':approx(f(1/4)+f(-1/4))', 0,
  'The log terms exchange under x ↦ −x. One numerical pair checks the identity.');
check('B4d', 'Inverse of the log ratio', 'define f(x)='+logRatio+':f((exp(1)-1)/(2*(exp(1)+1)))', 1,
  'Exponentiate the relation, solve for x, and swap input and output. The inverse domain is all real numbers.');
check('B4ei', 'Parameter threshold for a positive area', 'solve(4/k<1 and k>0,k)', 'k>4',
  'Compare the gradient of the scaled function with that of the symmetry line, then use the increasing slope on the positive branch.');
reasoning('B4eii', 'Redacted by VCAA', 'The official paper and report omit this part, so there is no public benchmark.');

check('B5a', 'Compose sine with a tabulated function', 'sin(2*pi/6)', 'sqrt(3)/2', 'Read the table at this argument to get 3.');
check('B5b', 'Chain-rule gradient from a table', '2*cos(pi/3)/9', '1/9');
check('B5c', 'Tangent using a tabulated value and gradient', 'expand(3+(x-pi/6)/9,x)', '(1/9)*x+3+(-1/54)*pi');
check('B5d', 'Average derivative from two tabulated values', 'approx((3-5)/(pi/6-pi/8))', -48/Math.PI);
record('B5e', 'Find four chain-rule zeros', [
  { source: 'solve(cos(2*x)=0,x)|0<=x<=pi', expected: 'x=(1/4)*pi or x=(3/4)*pi' },
  { source: 'solve(sin(2*x)=sqrt(2)/2,x)|0<=x<=pi', expected: 'x=(1/8)*pi or x=(3/8)*pi' },
], 'Find two zeros of the cosine factor and two zeros of the outer derivative from the supplied table.');

export default rows;

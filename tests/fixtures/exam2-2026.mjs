// Study CAS entries derived from the standard 2026 VCAA Methods Exam 2.
const rows = [];
const check = (source, expected, tolerance) => ({ source, expected, ...(tolerance === undefined ? {} : { tolerance }) });
const add = (question, topic, workflow, status, checks, notes) => rows.push({
  year: 2026, question, topic, workflow, status, checks, ...(notes ? { notes } : {}),
});
const full = (question, topic, workflow, ...checks) => add(question, topic, workflow, 'full', checks);
const alternative = (question, topic, workflow, notes, ...checks) => add(question, topic, workflow, 'alternative', checks, notes);
const partial = (question, topic, workflow, notes, ...checks) => add(question, topic, workflow, 'partial', checks, notes);
const reasoning = (question, topic, notes) => add(question, topic, 'Interpret the supplied diagram or algebraic structure', 'independent', [], notes);

reasoning('A1', 'Transform a point', 'Apply the ordered coordinate transformations to select (2,9).');
full('A2', 'Detect parallel noncoincident lines', 'Substitute the given parameter and solve both linear equations.',
  check('solve(system((2/3)*x-y/3=-10,-2*x/3+y/3=4),{x,y})', 'false'));
alternative('A3', 'Evaluate a conditional algorithm', 'Evaluate the algorithm at the supplied input.',
  'Translate the branches to the equivalent Calculator piecewise expression, retaining exact π for branch selection.',
  check('round(piecewise(ln(x+4),x<-2,sin(pi*x)+1,x<=2,ln(4-x))|x=pi,3)', -.153));
alternative('A4', 'Expected value of a discrete law', 'Normalize and take the weighted mean.',
  'Use a common variable for ln(k), which is obtained from normalization.',
  check('linSolve(system(a+a/2+a/2+1/5=1,m=a/2+2*a/2+3/5),{a,m})', '{2/5, 6/5}'));
reasoning('A5', 'Local maximum from a derivative sketch', 'Read the positive-to-negative sign change at x=5.');
alternative('A6', 'Find the normal and rule out a quadrant', 'Form the normal line and inspect its signs.',
  'Use the known point and slope to construct an auxiliary straight line with the same normal.',
  check('normalLine(5*(x-5)/4-3,x,5)|x=0', '1'));
reasoning('A7', 'Set up the unsigned area', 'Read the upper and lower boundaries on the three shaded intervals.');
partial('A8', 'Range of a restricted difference', 'Graph the restricted expression and find its largest value and limiting behavior.',
  'Find the endpoint maximum on the finite interior search interval and take the exact left-hand limit at the pole. Establish global monotonicity separately.',
  check('define f(x)=sin(3*x)-1/(x-pi/6)^2:f(nfMax(f(x),x,-pi/6,.52))', -1-9/Math.PI**2),
  check('limit(sin(3*x)-1/(x-pi/6)^2,x,pi/6,-1)', '-∞'));
alternative('A9', 'Determine the shape parameter in a conditional tail', 'Solve the conditional probability obtained from two integrals.',
  'Use the analytic antiderivative of the Pareto density before numerical solving.',
  check('nSolve((2^(-a)-4^(-a))/(1-4^(-a))=1/5,a,1/2,4)', 2));
alternative('A10', 'Transform a derivative back to the original function', 'Differentiate and verify the proposed horizontal and vertical transforms.',
  'The derivative has amplitude π, and shifting its sine phase by −π/2 recovers the cosine after scaling.',
  check('define f(x)=cos(pi*x+3):define df(x)=d(f(x),x):df(1/3-1/2)/pi-f(1/3)', 0));
alternative('A11', 'Differentiability at a piecewise junction', 'Match the values and slopes at the join.',
  'Matching the slopes gives sin(a)=1. Both retained points satisfy continuity.',
  check('solve(sin(a)=1,a)|-2*pi<=a<=2*pi', 'a=(-3/2)*pi or a=(1/2)*pi'));
alternative('A12', 'Conditional geometric probability', 'Find the ratio of triangular area to the total shaded area.',
  'Use the 120-degree isosceles sector and interpret the shading from the diagram.',
  check('(2^2*sin(2*pi/3)/2)/(pi*2^2/3)', 3*Math.sqrt(3)/(4*Math.PI)));
full('A13', 'Area under a vertical scaling', 'Solve the resulting absolute-value equation.',
  check('solve(abs(1-k)=3,k)', 'k=-2 or k=4'));
reasoning('A14', 'Intercepts of a composite function', 'The square-root inner function covers precisely the nonnegative outer inputs.');
full('A15', 'Conditional sampling without replacement', 'Count outcomes by combinations after excluding yellow.',
  check('nCr(4,1)*nCr(8,2)/nCr(12,3)', '28/55'));
alternative('A16', 'Trapezoidal approximation with logarithmic nodes', 'Evaluate heights at the evenly spaced endpoints and use the trapezoid weights.',
  'Use the laws of logarithms and exponents to simplify the three nonzero heights before summing.',
  check('log(2,3)*(2*1+2*(3/2)+7/4)/2', 27*Math.log(2)/(8*Math.log(3))));
alternative('A17', 'Continuous normalized sine density', 'Match the zero tails and normalize by integration.',
  'Solve the boundary condition for p first, then take the reciprocal of the nonzero integral.',
  check('solve(sin(pi/6)+p=0,p)', 'p=-1/2'),
  check('1/integral(sin(x)-1/2,x,pi/6,5*pi/6)', 3/(3*Math.sqrt(3)-Math.PI)));
full('A18', 'Use a derivative condition to find a tangent intercept', 'Solve for the parameter and evaluate the tangent at zero.',
  check('a:=d((m*x+1)/(m*x-1),x)|x=1:solve(a=-5/8 and m>1,m)', 'm=5'),
  check('tangentLine((5*x+1)/(5*x-1),x,1)|x=0', '17/8'));
alternative('A19', 'Find the perpendicular distance between parallel lines', 'Apply the normal-projection formula to the proposed translation.',
  'Derive the perpendicular unit vector from the given slope and match the choices.',
  check('abs(4*4-3*(-3))/sqrt(4^2+3^2)', '5'));
reasoning('A20', 'Compare a quadratic and its companion line', 'Compare slopes and opposite intercepts across the supplied graph choices.');

const cubic = 'define f(x)=(x-6*d)*(x-d+1)*(x-d^2):';
full('B1ai', 'Symbolic ordinate of a cubic', 'Evaluate the function at zero.',
  check(cubic+'factor(f(0),d)', '-6*d^3*(d-1)'));
full('B1aii', 'Positive y-intercept condition', 'Solve the parameter inequality.',
  check('solve(6*d^3*(1-d)>0,d)', 'd>0 and d<1'));
full('B1aiii', 'Recover the parameter from a y-intercept', 'Solve the polynomial equation for all real values.',
  check('solve(6*d^3*(1-d)=81/128,d)', 'd=3/4'));
alternative('B1bi', 'Require all x-intercepts to be positive', 'Combine the inequalities for the three roots.',
  'Derive the individual conditions from the supplied factored form.',
  check('solve(6*d>0 and d-1>0 and d^2>0,d)', 'd>1'));
alternative('B1bii', 'Find repeated-root parameters', 'Solve all pairwise equalities among the roots of the cubic.',
  'Use the factorization to enumerate all candidate pairs, then collect the distinct parameter values.',
  check('solve(6*d=d-1 or 6*d=d^2 or d-1=d^2,d)', 'd=-1/5 or d=0 or d=6'));
alternative('B1biii', 'Two nearby negative intercepts', 'Solve the absolute separation equation with the negativity conditions.',
  'The nonnegative intercept d² cannot occur in this pair.',
  check('solve(abs(6*d-(d-1))=5 and d<0,d)', 'd=-6/5'));

const pendulum = 'define f(t)=-10*e^(-t)*sin(6*t):';
full('B2ai', 'All equilibrium times', 'Use the exact bounded solver on the displacement equation.',
  check(pendulum+'solve(f(t)=0,t)|0<=t<=2', 't=0 or t=(1/6)*pi or t=(1/3)*pi or t=(1/2)*pi'));
full('B2aii', 'All stationary times', 'Differentiate and solve on the full time interval.',
  check(pendulum+'solve(d(f(t),t)=0,t)|0<=t<=2', 't=arctan(6)/6 or t=(arctan(6)+pi)/6 or t=(arctan(6)+pi*2)/6 or t=(arctan(6)+pi*3)/6'));
alternative('B2aiii', 'Range of damped motion', 'Find the extrema and evaluate their ordinates.',
  'The first two alternating extrema set the range because the amplitude envelope decays.',
  check(pendulum+'{round(f(nfMin(f(t),t,0,2)),2),round(f(nfMax(f(t),t,0,2)),2)}', '{-7.8, 4.62}'));
full('B2aiv', 'Mean displacement', 'Compute the definite integral divided by duration.',
  check(pendulum+'round(nInt(f(t),t,0,2)/2,2)', -.73));
alternative('B2bi', 'First equilibrium time as a parameter expression', 'Solve the exact trigonometric equation and identify the first positive root.',
  'Use the sine family after cancelling the positive exponential factor. The given k>0 assumption excludes the k=0 branch and gives the first positive member at n1=1.',
  check('solve(sin(k*t)=0,t)', 'k≠0 and t=pi*n1/k or k=0'));
const stationaryFamily = 'solve(d(-10*e^(-t)*sin(k*t),t)=0,t)';
alternative('B2bii', 'First stationary time in terms of k', 'Solve the differentiated damped sine model symbolically.',
  'Select n1=0 in the exact family because k is positive and arctan(k) lies between 0 and π/2.',
  check(stationaryFamily, 'k≠0 and t=(arctan(k)+pi*n1)/k or k=0'));
alternative('B2biii', 'Adjacent stationary times as a function of k', 'Compare adjacent members of the stationary-point family.',
  'Use a common denominator k and cancel u=arctan(k)+π·n1 from the two numerators.',
  check('expand(u+pi-u,u)/k', 'pi/k'),
  check('nSolve(d(-10*e^(-t)*sin(4*t),t)=0,t,1,1.4)-nSolve(d(-10*e^(-t)*sin(4*t),t)=0,t,0,.5)', Math.PI/4));
const regionA = 'integral(20*e^(-t)*sin(4*t),t,0,pi/4)';
const regionB = 'integral(-20*e^(-t)*sin(4*t),t,pi/4,pi/2)';
full('B2ci', 'Exact integral between two damped waves', 'Integrate the positive curve difference on the first lobe.',
  check(regionA, '(20/17)*e^((-1/4)*pi)*4+80/17'),
  check(regionA, 80*(1+Math.exp(-Math.PI/4))/17));
full('B2cii', 'Exact ratio of two adjacent bounded areas', 'Integrate both positive lobe areas and divide.',
  check(regionB+'/'+regionA, '((-20/17)*e^((-1/2)*pi)*-4-(-20/17)*e^((-1/4)*pi)*4)/((20/17)*e^((-1/4)*pi)*4+80/17)'),
  check(regionB+'/'+regionA, Math.exp(-Math.PI/4)));
full('B2ciii', 'Sum the geometric series of lobe areas', 'Use the area and ratio from the previous parts in a finite geometric sum.',
  check('a:=80*(1+e^(-pi/4))/17:r:=e^(-pi/4):round(a*(1+r+r^2+r^3),3)',12.049));

const logCurve = 'define f(x)=x*log(x/2,10):';
partial('B3a', 'Sketch a logarithmic product with labelled extrema and endpoints', 'Plot the restricted rule and trace its endpoint and local minimum.',
  'The endpoint and minimum coordinates are checked. Mark the limiting endpoint at zero as open on the sketch.',
  check(logCurve+'{round(nfMin(f(x),x,0,4),3),round(f(nfMin(f(x),x,0,4)),3),round(f(4),3)}', '{0.736, -0.32, 1.204}'),
  check(logCurve+'limit(f(x),x,0,1)','0'));
alternative('B3b', 'Determine the decreasing interval', 'Find the turning-point abscissa and check the derivative sign below it.',
  'Reduce the derivative condition by hand to log(x/2)<−1, allowing the turning point in the interval for strict decrease.',
  check(logCurve+'nSolve(d(f(x),x)=0,x,.1,1)',2/Math.E));
full('B3c', 'Recover the integer Newton starting value', 'Apply the Newton iteration expression to positive integer candidates.',
  check(logCurve+'define next(x)=x-(f(x)-1/5)/d(f(x),x):{round(next(3),3),round(next(4),3),round(next(5),3)}','{2.462, 2.634, 2.85}'));
partial('B3di', 'Intersection of parametrized logarithmic products', 'Solve f(x)=g(x) subject to x>0 and n>0, n≠1.',
  'Cancel x only on the positive domain and use the log product rule. The calculator can check a parameter specialization.',
  check(logCurve+'nSolve(f(x)=3*x*log(3*x/2,10),x,.1,2)',2*3**(-1.5)));
partial('B3dii', 'Reduction to a linear function of x', 'Simplify the difference and read its gradient.',
  'Apply the logarithm quotient identity. Numerical derivative of a specialization verifies the resulting formula.',
  check(logCurve+'d(f(x)-x*log(3*x/2,10),x)|x=2',-Math.log10(3)));

const heightDensity = 'define h(x)=3/4-3*(10-x)^2/4:';
full('B4ai', 'Integrate a continuous density', 'Integrate the density from the support edge to 9.5.',
  check(heightDensity+'integral(h(x),x,9,19/2)','5/32'));
full('B4aii', 'Find a second moment', 'Integrate the density weighted by x².',
  check(heightDensity+'integral(x^2*h(x),x,9,11)','501/5'));
full('B4aiii', 'Conditional probability between two heights', 'Divide the two definite probability integrals.',
  check(heightDensity+'integral(h(x),x,37/4,19/2)/integral(h(x),x,9,19/2)','29/40'));
alternative('B4aiv', 'Infer a sample proportion from a binomial mass', 'Compare the binomial probabilities at all possible counts.',
  'Use the complementary probability from the density, then identify the matching list entry.',
  check('seq(round(binomPdf(10,27/32,j),4),j,0,10)','{0, 0, 0, 0.0002, 0.0015, 0.01, 0.0452, 0.1394, 0.2822, 0.3386, 0.1829}'));
full('B4bi', 'Normal upper tail', 'Use Normal Cdf with an unbounded upper end.',
  check('round(normCdf(3,∞,4,.5),3)',.977));
full('B4bii', 'Recover a normal standard deviation', 'Solve the normal CDF equation for sigma.',
  check('round(nSolve(normCdf(3,∞,4,s)=.9,s,.01,2),3)',.78));
reasoning('B4ci', 'Second moment of a normal distribution', 'Use variance plus the square of the mean.');
alternative('B4cii', 'Probability for a transformed normal radius', 'Undo the volume transform and use the normal CDF.',
  'The squared radius yields both positive and negative intervals under the unbounded model. Their total is required.',
  check('a:=sqrt(60/pi):b:=sqrt(70/pi):round(normCdf(a,b,4.5,.25)+normCdf(-b,-a,4.5,.25),3)',.509));
full('B4di', 'Proportion confidence interval', 'Run a 1-Prop z Interval with 150 successes and 2,000 trials at 90%.',
  check('zInterval_1Prop 150,2000,.9:{round(stat.CLower,3),round(stat.CUpper,3)}','{0.065, 0.085}'));
alternative('B4dii', 'Strictly constrain the upper endpoint', 'Find the largest integer count meeting the endpoint inequality.',
  'Use the upper Wald-bound expression and verify the adjacent integer counts.',
  check('define u(j)=j/2000+invNorm(.95)*sqrt((j/2000)*(1-j/2000)/2000):{floor(nSolve(u(j)=.1,j,150,220)),u(179)<.1,u(180)<.1}','{179, true, false}'));

const inversePair = 'define f(x)=1-1/(x-1+k)^2:define g(x)=1/sqrt(1-x)+1-k:';
full('B5ai', 'Evaluate a sum of functions', 'Substitute k=1 and x=1/3.',
  check('k:=1:'+inversePair+'f(1/3)+g(1/3)', Math.sqrt(3/2)-8));
partial('B5aii', 'Sketch a function on a restricted domain', 'Plot f+g over [1/3,1) and trace the included endpoint.',
  'The end value and its one-sided behavior are established. Endpoint labelling on a restricted graph requires manual interpretation.',
  check('k:=1:'+inversePair+'f(1/3)+g(1/3)', Math.sqrt(3/2)-8),
  check('k:=1:'+inversePair+'limit(f(x)+g(x),x,1,-1)','∞'));
alternative('B5b', 'Parameterized x-intercept', 'Solve the rational equation under x>1−k.',
  'The substitution u=x−1+k reduces to an exact single positive root.',
  check('solve(1-1/u^2=0 and u>0,u)', 'u=1'));
alternative('B5c', 'Ranges of an inverse-function pair', 'Determine endpoint behavior and combine it with strict monotonicity.',
  'Set u=x−1+k>0 for f. For g, v=sqrt(1−x) decreases from infinity to zero, and 1/v decreases in v. The four one-sided limits exclude both finite asymptotes and give the ranges (−∞,1) and (1−k,∞).',
  check('limit(1-1/u^2,u,0,1)','-∞'),
  check('limit(1-1/u^2,u,∞)','1'),
  check('limit(1/sqrt(1-x),x,1,-1)','∞'),
  check(inversePair+'limit(g(x),x,1,-1)','∞'),
  check(inversePair+'limit(g(x),x,-∞)','1-k'),
  check('solve(d(1-1/u^2,u)>0 and u>0,u)', 'u>0'),
  check('solve(d(1/v,v)<0 and v>0,v)', 'v>0'));
alternative('B5di', 'Derive the inverse rule with a parameter', 'Solve for the input and choose the positive radical branch.',
  'Clear the denominator and use u=x−1+k. The domain selects the positive radical before undoing the translation. The exact solver supplies both conditional branches.',
  check('solve((1-y)*u^2=1,u)','1-y≠0 and (1/(1-y)≥0 and (u=-sqrt(1/(1-y)) or u=sqrt(1/(1-y))))'),
  check('k:=5:'+inversePair+'approx(f(g(-2)))',-2),check('k:=5:'+inversePair+'g(f(2))','2'));
reasoning('B5dii', 'Compose a function with its inverse', 'Use the inverse identity of the preceding part on the original domain.');
reasoning('B5diii', 'Range of the inverse composition', 'The inverse composition is the identity on x<1.');
alternative('B5e', 'Area between inverse curves', 'Find both intersections, then integrate the difference.',
  'Both curves are increasing and inverse, so intersect on y=x. Solve the polynomial after clearing the denominator on x>−1.',
  check('k:=2:'+inversePair+'solve(f(x)=x,x)|-1/2<=x<=.9','x=0 or x=(-1/2)*(1-sqrt(5))'),
  check('k:=2:'+inversePair+'nInt(f(x)-g(x),x,nSolve(f(x)=x,x,-.1,.1),nSolve(f(x)=x,x,.5,.8))', (5*Math.sqrt(5)-11)/2));
partial('B5f', 'Parameter criterion for exactly two intersections', 'Use the minimum of u+1/u² on u>0 to determine the threshold.',
  'Set u=x−1+k and use monotonicity on either side of the minimum. The calculator verifies the threshold numerically.',
  check('define p(u)=u+1/u^2:p(nfMin(p(u),u,.1,10))', 3*Math.cbrt(2)/2));
alternative('B5g', 'Transform an inverse-root function', 'Match the coefficient and constant term.',
  'Read the scale in the radical, distribute it, then subtract the transformed intercept shift.',
  check('k:=3:'+inversePair+'define w(x)=1/sqrt(2-2*x)+k:approx(w(1/4)-g(1/4)/sqrt(2)-(k-(1-k)/sqrt(2)))',0));

export default rows;

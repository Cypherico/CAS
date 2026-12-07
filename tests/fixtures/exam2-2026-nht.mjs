// Study CAS entries derived from the 2026 VCAA Northern Hemisphere Timetable Methods Exam 2.
const rows = [];
const check = (source, expected, tolerance) => ({ source, expected, ...(tolerance === undefined ? {} : { tolerance }) });
const add = (question, topic, workflow, status, checks, notes) => rows.push({
  year: 2026, edition: 'NHT', question, topic, workflow, status, checks, ...(notes ? { notes } : {}),
});
const full = (question, topic, workflow, ...checks) => add(question, topic, workflow, 'full', checks);
const alternative = (question, topic, workflow, notes, ...checks) => add(question, topic, workflow, 'alternative', checks, notes);
const partial = (question, topic, workflow, notes, ...checks) => add(question, topic, workflow, 'partial', checks, notes);
const reasoning = (question, topic, notes) => add(question, topic, 'Interpret the supplied diagram or algebraic structure', 'independent', [], notes);

full('A1','Proportion confidence interval','Run a 1-Prop z Interval and round both bounds.',
  check('zInterval_1Prop 230,300,.95:{round(stat.CLower,3),round(stat.CUpper,3)}','{0.719, 0.815}'));
reasoning('A2','Trace a nested-loop enumeration','Six ordered pairs precede the second outer-loop iteration. Its third pair is (2,3).');
full('A3','Standardize a normal tail','Evaluate the original and standardized upper-tail probabilities.',
  check('normCdf(20,∞,15,2)-normCdf(5/2,∞)',0));
full('A4','Preimage of a half-open range','Solve the two inequalities simultaneously.',
  check('solve(-2<4/x+2 and 4/x+2<=1,x)','x≥-4 and x<-1'));
alternative('A5','First Newton iterate','Differentiate and substitute into the Newton formula.',
  'Cancel the common exponential factor by hand to obtain 1+a−2e^a.',
  check('define f(x)=e^(-x)-2:approx((x-f(x)/d(f(x),x))-(1+x-2*e^x))|x=2',0));
alternative('A6','Invert a translated exponential','Swap the input and output and solve with the domain x>3.',
  'Isolate the exponential and convert to a logarithm, then verify the inverse composition.',
  check('define f(x)=2^(x-1)+3:f(log(2*7-6,2))',7));
reasoning('A7','Locate a zero from two plots','Read the sign change of f+g from the supplied graphs.');
full('A8','Identify an invalid log quotient rule','Solve the original exponential equation and compare the claimed intermediate identity.',
  check('nSolve((3/4)^x=3,x,-6,0)', Math.log(3)/Math.log(3/4)));
alternative('A9','Common tangent of two quadratics','Find equal tangent-line intercepts as functions of a common slope.',
  'First express each tangency abscissa in terms of slope. Substitute both into the tangent intercept formula.',
  check('solve(-(m-4)^2/4=-(m+10)^2/4+21,m)','m=0'));
reasoning('A10','Binomial variance trend','On p>1/2, p increases and p(1−p) decreases.');
reasoning('A11','Compare polynomial roots and coefficients','The shared roots determine the monic quadratic. The conclusion also holds when both roots coincide.');
alternative('A12','Common zeros of the sine family','Solve the n=1 case, then use known integer-multiple zeros for all n.',
  'The first member bounds the candidate set. Each retained point is an integer multiple of π.',
  check('solve(sin(x)=0,x)|0<=x<=2*pi','x=0 or x=pi or x=2*pi'));
full('A13','Distinguish valid trig families','Solve over a full period and evaluate the disputed representative.',
  check('solve(sin(2*x)=sqrt(3)/2,x)|0<=x<=pi','x=(1/6)*pi or x=(1/3)*pi'),
  check('sin(2*5*pi/6)',-Math.sqrt(3)/2));
alternative('A14','Find parameters of an inconsistent system','Combine the determinant-zero equation and given point.',
  'Check the intercept ratios afterward to exclude coincident lines.',
  check('linSolve(system(2*b+3*a=0,a+2*b=2),{a,b})','{-1, 3/2}'));
reasoning('A15','Mean value after transformations','Apply a horizontal substitution, then the vertical scale and shift.');
reasoning('A16','Period after transforming a trigonometric product','Determine the least common period before applying the horizontal dilation.');
reasoning('A17','Compose two functions given by graphs','Follow the second graph into the first and track the direction on each branch.');
reasoning('A18','Match a function to a derivative plot','Use increasing and decreasing intervals and stationary points.');
alternative('A19','Conditional probability of a winning sequence','Enumerate the two orders and divide by the winning tail.',
  'Cancel the common p² after forming the two probabilities.',
  check('comDenom(2*(1-p)*p^2/(3*p^2*(1-p)+p^3),p)','(2*p-2)/(2*p-3)'));
partial('A20','Optimize a fixed-volume cylinder','Express surface area in terms of radius and minimize symbolically.',
  'For arbitrary positive V, the minimum is 3 times the cube root of 2πV². The test specializes V before finding the minimum.',
  check('define s(r)=2*pi*r^2+2*(2*pi)/r:s(nfMin(s(r),r,1/4,6))',6*Math.PI));

full('B1a','Initial exponential temperature','Evaluate at time zero.',check('6+27*e^(-k*0)','33'));
alternative('B1b','Horizontal asymptote of the cooling model','Find the large-time limit.',
  'The measured temperature implies positive k. Establish that condition before taking the limit.',
  check('limit(6+3^(3-t),t,∞)','6'));
full('B1c','Recover the cooling constant','Solve the exponential equation for k.',
  check('solve(6+27*e^(-2*k)=9,k)','k=(-1/2)*ln(1/9)'));
full('B1d','Time to a target temperature','Solve the calibrated model for t and round.',
  check('round(nSolve(6+3^(3-t)=8.5,t,0,4),2)',2.17));
full('B1ei','Recover an antiderivative joined continuously','Integrate the given growth rate and impose the matching temperature.',
  check('define a(t)=integral(14*e^(-t),t):solve(a(3)+c=7,c)','c=7--14*e^(-3)'));
const cooling = 'define h(t)=piecewise(6+3^(3-t),t<=3,7+14*e^(-3)-14*e^(-t)):';
full('B1eii','Differentiate a continuous piecewise function','Differentiate the whole piecewise rule, check values on both branches and inspect the derivative at the kink.',
  check(cooling+'d(h(t),t)|t=2',-3*Math.log(3)),
  check(cooling+'d(h(t),t)|t=4',14*Math.exp(-4)),
  check(cooling+'d(h(t),t)|t=3','undef'));
reasoning('B1fi','Read an ordered transformation','The affine rule scales the function before translating vertically.');
reasoning('B1fii','Reverse the order of affine transformations','Factor the scale out of the temperature conversion.');

const curve = 'define f(x)=x/(x^2+1):';
full('B2a','Find and evaluate both stationary points','Solve the derivative equation and evaluate the abscissas.',
  check(curve+'solve(d(f(x),x)=0,x)','x=-1 or x=1'),check(curve+'{f(-1),f(1)}','{-1/2, 1/2}'));
alternative('B2b','Unsigned area of an odd rational curve','Integrate the absolute area between both intercept bounds.',
  'Use odd symmetry and substitute u=1+x² on the positive half to obtain an exact logarithm.',
  check('integral(1/u,u,1,2)','ln(2)'));
full('B2c','Tangent at the origin','Use Tangent Line at x=0.',
  check(curve+'tangentLine(f(x),x,0)','x'));
alternative('B2d','Two tangents at a supplied slope','Solve the derivative equation and find both tangent intercepts.',
  'Clear the strictly positive denominator and recognize the squared quadratic to retain exact roots.',
  check('solve((x^2-3)^2=0,x)','x=-sqrt(3) or x=sqrt(3)'),
  check(curve+'tangentLine(f(x),x,sqrt(3))|x=0',3*Math.sqrt(3)/8),
  check(curve+'tangentLine(f(x),x,-sqrt(3))|x=0',-3*Math.sqrt(3)/8));
alternative('B2ei','Check a symbolic secant formula','Put the secant numerator over a common denominator and expand.',
  'Manually cancel the nonzero factor b−a. Expanding the cleared identity checks equality for all admissible a and b.',
  check('expand(expand(b*(a^2+1)-a*(b^2+1)-(1-a*b)*(b-a),a),b)','0'));
full('B2eii','Equal values on opposite sides of the maximum','Solve the simplified zero-secant condition.',
  check('solve(1-a*b=0,a)','b≠0 and a=-1/-b'));
alternative('B2fi','Find stationary abscissas with a parameter','Differentiate the rational expression and solve the numerator equation.',
  'The denominator is strictly positive under the given condition k>0.',
  check('solve(k-x^2=0,x)','k≥0 and (x=-sqrt(k) or x=sqrt(k))'));
alternative('B2fii','Restrict a parameter for decreasing behavior','Find the condition for the positive stationary point to lie at or below 1.',
  'Positive denominator makes the derivative sign depend on k−x². Include k=1 because x=1 is the endpoint.',
  check('solve(k-1<=0 and k>0,k)','k>0 and k≤1'));
alternative('B2fiii','Exact two-lobe area across a parameter family','Integrate the difference between the rational curve and its chord.',
  'Use symmetry and substitute u=1+x²/k in the rational integral. The chord contributes 1/2 across both lobes.',
  check('integral(1/u,u,1,2)-1/2','ln(2)-1/2'));

const density = 'define f(x)=piecewise(x/250,5<=x and x<=15,(x-45)^2/15000,15<x and x<=45,0):';
partial('B3ai','Sketch the piecewise density','Plot the supplied rule and show both one-sided values at each boundary.',
  'Values at 5 and 15 check the specified pieces. The plot does not mark included versus excluded endpoints.',
  check(density+'{f(0),f(5),f(15),f(45),f(50)}','{0, 1/50, 3/50, 0, 0}'));
alternative('B3aii','Mean of a piecewise continuous distribution','Integrate x times the density.',
  'Split the exact calculation at the join rather than integrating a single symbolic piecewise expression.',
  check('round(integral(x^2/250,x,5,15)+integral(x*(x-45)^2/15000,x,15,45),1)',17.8));
full('B3bi','Upper normal tail','Use Normal Cdf with an unbounded upper end.',
  check('round(normCdf(12,∞,16.5,5),3)',.816));
full('B3bii','Normal percentile','Use inverse normal at left area 0.85.',
  check('round(invNorm(.85,16.5,5),1)',21.7));
full('B3biii','Probability of two difficult trails','Use Binomial Pdf at count 2.',
  check('round(binomPdf(10,.15,2),3)',.276));
full('B3biv','Strictly exceed a proportion threshold','Convert >1/3 of 10 trials to a minimum integer count of 4, then use inclusive CDF bounds.',
  check('round(binomCdf(10,.15,4,10),3)',.05));
alternative('B3bv','Minimum sample size using a normal approximation','Use the normal inverse and test adjacent sample sizes.',
  'Rearrange the standardized inequality for n and round up.',
  check('ceiling(invNorm(.95)^2*.15*.85/.05^2)','138'));
full('B3ci','Probability across two equally weighted models','Combine the density tail and the normal tail.',
  check('round((integral((x-45)^2/15000,x,15,45)+normCdf(15,∞,16.5,5))/2,3)',.609));
full('B3cii','Conditional source probability','Use the weighted tails to apply Bayes’ rule.',
  check('a:=integral((x-45)^2/15000,x,15,45):round(a/(a+normCdf(15,∞,16.5,5)),3)',.493));

reasoning('B4a','Read off stationary abscissas','Read the four points explicitly listed in the prompt.');
reasoning('B4bi','Count horizontal intersections','Read the graph at the ordinate levels where the count is exactly two.');
reasoning('B4bii','Count horizontal intersections','Read the two disjoint ordinate intervals where the count is exactly three.');
reasoning('B4ci','Reflect the two local extrema','Reflect the supplied local minima (2,0) and (4,1) in the x-axis.');
reasoning('B4cii','Find translation after two reflections','Match the endpoints to obtain a horizontal input shift of 5 and vertical shift −3.');
reasoning('B4di','Domain of a restricted inverse','Read the range [0,2] of the specified branch.');
reasoning('B4dii','Evaluate an inverse at a pictured endpoint','The point (1,2) is on the chosen branch.');
reasoning('B4ei','Prove the inverse-branch restriction','Any noninteger m places a turning point strictly inside the unit interval.');
reasoning('B4eii','Find branches containing an integer preimage','The only integer x where f(x)=1 is x=4. Its two neighboring unit intervals have m=3 and m=4.');

const composition = 'define g(x)=x^3-x^2-x+3:';
alternative('B4fi','Range the inner function on an open interval','Locate stationary points and evaluate all endpoint limits.',
  'The upper endpoint is excluded. Compare the four critical and limiting values to obtain the range and check containment in the outer domain.',
  check(composition+'solve(d(g(x),x)=0,x)','x=-1/3 or x=1'),
  check(composition+'{g(-4/5),g(-1/3),g(1),g(9/5)}','{331/125, 86/27, 2, 474/125}'));
alternative('B4fii','Find the minimum of a composition with a pictured outer function','Read the least outer value across the inner range and solve its preimage.',
  'The graph gives minimum f(2)=0 on the inner range. Solve g(x)=2 only on the actual domain.',
  check(composition+'solve(g(x)=2,x)|-4/5<x<9/5','x=1'));
alternative('B4fiii','All stationary points of the composition','Use the chain rule and solve the union of the outer-stationary preimages and inner stationary points.',
  'The pictured outer curve can have zero slope only at inner values 2 and 3. Deduplicate the overlapping zero x=1.',
  check(composition+'solve(d(g(x),x)=0 or g(x)=2 or g(x)=3,x)|-4/5<x<9/5','x=(1-sqrt(5))/2 or x=-1/3 or x=0 or x=1 or x=(1+sqrt(5))/2'));

export default rows;

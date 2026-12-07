// Source locators refer to the standard VCAA Methods Exam 2 papers and reports.
const rows = [];
function audit(year, question, topic, checks = [], notes) {
  rows.push({ year, question, topic, checks: checks.map(check => Array.isArray(check)
    ? { source: check[0], expected: check[1], ...(check[2] ? { settings: check[2] } : {}) } : check),
  ...(notes ? { notes } : {}) });
}
const a = (question, topic, checks, notes) => audit(2016, question, topic, checks, notes);
a('A1','Linear restricted inverse', [['solve(5-x=-4,x)','x=9'],['solve(5-x=5,x)','x=0']], 'Transfer the open and closed endpoints from the range.');
a('A2','Sinusoidal period and range', [['2*pi/(pi/2)',4], ['{1-2,1+2}','{-1, 3}']]);
a('A3','Derivative sign from graph', [], 'Read the decreasing intervals and open endpoints from the supplied graph.');
a('A4','Average rate with a radical', [['((3*3^2-2*sqrt(3+1))-(-2*sqrt(1)))/3','25/3']]);
a('A5','Inverse of a radical', [['solve(sqrt(2*x-6)=y,x)','y≥0 and x=(y^2+6)/2']]);
a('A6','Squared distance on a sine curve', [['(3*pi/4-pi/4)^2+(sin(2*3*pi/4)-sin(2*pi/4))^2',Math.PI**2/4+4]]);
a('A7','Matching discrete outcomes', [['(1/2)^2+(1/4)^2+(1/5)^2+(1/20)^2','71/200']]);
a('A8','Match a curve to a model', [], 'Compare the graph with the candidate models.');
a('A9','Recognise a product-rule antiderivative', [['d(exp(2*x)*(x/2-1/4),x)|x=1',Math.E**2]], 'The numerical specialization checks the derivative. For general k the antiderivative assumes k≠0.');
a('A10','Tangent parallel to a chord', [['nSolve(2*x=5/sqrt(5),x)',Math.sqrt(5)/2]]);
a('A11','Verify a function identity', [['1/2-1/3=(3-2)/(2*3)','true']], 'A sample checks the identity; proving it for all nonzero inputs is reasoning.');
a('A12','Compose a reflection and dilation', [['-(2*(2*3)-5)',-7]], 'Evaluation checks the transformed function at a sample.');
a('A13','Select a signed area integral', [], 'Interpret the diagram to identify the pieces and signs.');
a('A14','Maximum inscribed rectangle area', [['round((2/sqrt(3))*(4-(2/sqrt(3))^2),7)',3.0792014]]);
a('A15','Sampling without replacement', [['(nCr(6,2)+nCr(4,2))/nCr(10,2)','7/15']]);
a('A16','Standard normal conversion', [['(12.5-12)/0.25',2]]);
a('A17','Binomial sample proportion tail', [['round(1-binomCdf(16,0.2,2),4)',0.6482]]);
a('A18','Invert a continuous CDF', [['round(nSolve((sin(x/2)+1)/2=(sqrt(3)+2)/4,x,3*pi,5*pi)/pi,8)',14/3]], 'Numerical inversion checks the exact multiple of π.');
a('A19','Bounds for a discrete expectation', [['{4*0+5*0^2,4*(1/5)+5*(1/5)^2}','{0, 1}']], 'Use normalization and monotonicity to decide the allowed endpoints.');
a('A20','Definite integral under an affine transformation', [['3*5+5*3',30]]);
a('B1a','Wave period and range', [['2*pi/(1/2)',4*Math.PI],['pi-2',Math.PI-2],['pi+2',Math.PI+2]]);
a('B1b','Differentiate a cosine wave', [['d(2*cos(x/2)+pi,x)|x=pi',-1]]);
a('B1c','Tangent to the cosine wave', [['tangentLine(2*cos(x/2)+pi,x,pi)|x=0',2*Math.PI]]);
a('B1d','Parallel tangent locations', [['solve(-sin(x/2)=1,x)|0<=x<=8*pi','x=3*pi or x=7*pi']], 'Add the point to the known unit gradient to form each line.');
a('B1e','Translate and scale to match derivative', [['1/2',0.5],['-pi/2',-Math.PI/2]], 'Phase and scaling are identified from the graph or trigonometric identities.');
a('B1f','Bounded mixed trigonometric equation', [['solve(cos(x/2)=-sin(x/2),x)|0<=x<=8*pi','x=(3/2)*pi or x=(7/2)*pi or x=(11/2)*pi or x=(15/2)*pi']]);
a('B2ai','Check an antiderivative and its constant', [['expand(d(-x^4/12+x^2/2-2*x/3+1,x)+(x+2)*(x-1)^2/3,x)','0'],['-0^4/12+0^2/2-2*0/3+1','1']]);
a('B2aii','Stationary points of an antiderivative', [['solve(-(x+2)*(x-1)^2/3=0,x)','x=-2 or x=1']]);
a('B2bi','Read a tangent intercept', [['-4*0/3+3',3]]);
a('B2bii','Normal through a known point', [['-1/(-4/3)','3/4'],['1/3-(3/4)*2','-7/6']]);
a('B2biii','Triangle area from intercepts', [['(3+7/6)*2/2','25/6']]);
a('B2ci','Find a second parallel tangent', [['solve(-(x+2)*(x-1)^2/3=-4/3,x)','x=-1 or x=2'],['-(-1)^4/12+(-1)^2/2-2*(-1)/3+1','25/12']]);
a('B2cii','Intersection and segment length', [['linSolve(system(y-1/3=3*(x-2)/4,y-25/12=-4*(x+1)/3),{x,y})','{23/25, -143/300}'],['(2-23/25)*5/4','27/20']]);
a('B3a','Binomial complement', [['round(1-binomCdf(22,0.1,0),4)',0.9015]]);
a('B3b','Conditional binomial tail', [['round(binomCdf(22,0.1,1,4)/(1-binomCdf(22,0.1,0)),4)',0.9311]]);
a('B3c','Normal tail with consistent units', [['round(normCdf(-∞,180,190,6),4)',0.0478]]);
a('B3d','Conditional sample proportion', [['normCdf(-∞,180,190,6)→p:round(binomCdf(100,p,6,100)/binomCdf(100,p,5,100),3)',0.658]]);
a('B3e','Recover a normal standard deviation', [['round(10/invNorm(0.88),4)',8.5107]]);
a('B3f','First occurrence probability', [['(1/2)^3','1/8']]);
a('B3g','Confidence interval for one proportion', [['round(6/100-invNorm(0.975)*sqrt((6/100)*(94/100)/100),2)',0.01],['round(6/100+invNorm(0.975)*sqrt((6/100)*(94/100)/100),2)',0.11]]);
a('B3hi','Continuous expectation', [['round(nInt(x*(210-x)*exp((x-210)/20)/400,x,0,210),2)',170.01]]);
a('B3hii','Continuous median', [['round(nSolve((230-m)*exp((m-210)/20)/20-(230)*exp(-210/20)/20=0.5,m,0,210),0)',176]], 'The source report notes that the density does not integrate to exactly one; the rounded median is unchanged.');
a('B4a','Polynomial division for rational decomposition', [['polyQuotient(2*x+1,x+2,x)','2'],['polyRemainder(2*x+1,x+2,x)','-3']]);
a('B4bi','Inverse of a rational function', [
  ['solve((2*x+1)/(x+2)=y,x)','2≠y and x=(2*y-1)/(2-y) and x+2≠0 or 2=y and 2*y=1 and x+2≠0'],
  ['solve((2*x+1)/(x+2)=y,x)|y=2','false'],
], 'Use the inverse branch and transfer the restriction from the original function. The other branch contains contradictory equalities.');
a('B4bii','Area between rational curve and diagonal', [['nInt((2*x+1)/(x+2)-x,x,-1,1)',4-3*Math.log(3)]]);
a('B4biii','Area with the inverse curve', [['2*nInt((2*x+1)/(x+2)-x,x,-1,1)',8-6*Math.log(3)]], 'Use reflection symmetry to double the area to the diagonal.');
a('B4c','Closest point on a rational curve', [['round(nSolve(x*(x+2)^3+3*(2*x+1)=0,x,-1/2,0),6)',-0.267949]], 'Uses the derivative of squared distance and the relevant graph branch.');
a('B4d','Monotonicity proof with a parameter', [], 'Prove the sign of the difference for ordered points in the domain.');
a('B4ei','Intersect a symbolic rational curve with a line', [
  ['solve((k*x+1)/(x+k)=-x,x)','(-k)^2-1≥0 and (x=-k-sqrt((-k)^2-1) or x=-k+sqrt((-k)^2-1)) and x+k≠0'],
  ['nSolve((3*x+1)/(x+3)=-x,x,-2.99,0)',-3+2*Math.sqrt(2)],
], 'Select the positive-radical branch using x>−k, then negate x to obtain the other coordinate.');
a('B4eii','Solve a parameter from an intersection', [['solve((k*(-1/2)+1)/(k-1/2)=1/2,k)','k=5/4']]);
a('B4eiii','Parameter inequality from triangle area', [['solve(k>1 and 2*k-5/2<=0,k)','k>1 and k≤5/4']], 'Use the geometric area condition and the monotonic crossing to obtain the rational inequality.');
a('B4fi','Bounded area with symbolic parameter', [
  ['integral(k+(1-k^2)/(x+k)-x,x)','k*x+(1-k^2)*ln(abs(x+k))-x^2/2'],
  ['nInt((2*x+1)/(x+2)-x,x,-1,1)',4-3*Math.log(3)],
], 'Divide the rational expression first, then evaluate the symbolic primitive at ±1. The given k>1 makes both log arguments positive.');
a('B4fii','Prove strict area bounds', [], 'The proof compares the bounded region with a triangle for every k>1.');

const b = (question, topic, checks, notes) => audit(2017, question, topic, checks, notes);
b('A1','Sinusoid period and range', [['2*pi/2',Math.PI],['{-5-1,5-1}','{-6, 4}']]);
b('A2','Derivative sign from graph', [], 'Read the decreasing interval between the supplied turning points.');
b('A3','Different colours without replacement', [['5*3/nCr(8,2)','15/28']]);
b('A4','Function composition from a table', [['define f(x)=piecewise(5,x=2,4,x=3):define g(x)=piecewise(5,x=2,2,x=3,1,x=4):f(g(3))','5']], 'The calculation encodes the supplied table.');
b('A5','Recover the centre of a confidence interval', [['(0.039+0.121)/2',0.08]]);
b('A6','Inverse graph identification', [], 'Reflect the supplied graph in the diagonal and compare the candidate diagrams.');
b('A7','Parameter for a quadratic to have no real roots', [['solve(4^2-4*(p-1)*(p-5)<0,p)','p<(-1/2)*(4*sqrt(2)-6) or p>(-1/2)*(-6-4*sqrt(2))']], 'Apply the discriminant to the quadratic case and check p=1 separately.');
b('A8','Isolate the exponent by logarithm', [['log(3^(-4*2+2+1),3)',-5]], 'Checks the inversion at a sample. The general rearrangement also checks the logarithm base.');
b('A9','Recover an endpoint from an average slope', [['solve((x^2-2*x+1)/(x-1)=8,x)','x=9']]);
b('A10','Matrix scaling of a sinusoidal graph', [['(3+2*sin(pi/4))/3',1+Math.SQRT2/3]], 'Use the inverse horizontal coordinate under the transformation.');
b('A11','Recover cubics from turning points', [['linSolve(system(3-2*a+b=0,27+6*a+b=0),{a,b})','{-3, -9}']]);
b('A12','Sum of bounded trigonometric roots', [['(-5*pi/6)+(-2*pi/3)+pi/6+pi/3',-Math.PI]], 'Find the ordered roots and choose an upper limit between the fourth and fifth roots.');
b('A13','Rational function identity', [['1/(1-1/2)^2=1/(1-(1/2)^2)','false']], 'A single valid input disproves the candidate identity.');
b('A14','Variance of a discrete distribution', [['expand(p+(1-3*p)-(-p+(1-3*p))^2,p)','-16*p^2+6*p']]);
b('A15','Maximum area of a rectangle', [['6*root(2,3)',6*Math.cbrt(2)]], 'Find the positive critical point of the area polynomial.');
b('A16','Recover binomial parameter from zero events', [['solve((1-p)^5=1/243,p)','p=2/3'],['round(binomCdf(5,2/3,4,5),4)',0.4609]]);
b('A17','Signed area on an even graph', [], 'Identify the sign of each lobe and pair lobes using symmetry.');
b('A18','Binomial moments and minimum sample size', [['solve(1/(n+1)<=1/100 and n≥0,n)','n≥99']], 'Equating squared mean and variance gives p=1/(n+1).');
b('A19','Normalize a shifted continuous density', [['round(nSolve(1+sin(k+1)-sin(k)=1,k,0,2),9)',Math.PI/2-0.5]]);
b('A20','Ratio of an integrated curve area and a triangle', [['round((nInt(3*sin(x)-cos(x),x,arctan(1/3),pi/2))/((pi/2)*3/2),8)',0.91769914]], 'The graph is used to identify the region.');
b('B1a','Turning points of a cubic', [['sqrt(15)/3',Math.sqrt(15)/3],['10*sqrt(15)/9',10*Math.sqrt(15)/9]], 'Obtain endpoints by solving the derivative equation.');
b('B1bi','Secant gradient', [['((1^3-5*1)-((-1)^3-5*(-1)))/2','-4']]);
b('B1bii','Length of cubic secant segment', [['sqrt(2^2+8^2)',2*Math.sqrt(17)]]);
b('B1ci','Parameterized distance expression', [['expand(2^2+(2-2*k)^2,k)','4*k^2-8*k+8']], 'Take the positive square root of the resulting squared distance.');
b('B1cii','Solve the parameter from a distance', [['solve(4*k^2-8*k+8=(k+1)^2,k)','k=1 or k=7/3']]);
b('B1di','Parameterized intersection', [['solve(x*(x^2-(k+1))=0,x)','x=0 or k+1≥0 and (x=-sqrt(k+1) or x=sqrt(k+1))']], 'Factor the equation first and choose the positive root in the requested region.');
b('B1dii','Parameterized bounded area', [['expand(4*integral((k+1-u)/2,u,0,k+1)-(k+1)^2,k)','0']], 'Use u=x² on the positive half of the bounded region. The identity checks the general area formula.');
b('B2a','Cycle extrema', [['{65-55*cos(0),65-55*cos(pi)}','{10, 120}']]);
b('B2b','Cycle duration', [['2*pi/(pi/15)',30]]);
b('B2c','Maximum rate on a sinusoidal cycle', [['(pi/2)/(pi/15)',7.5]], 'Differentiate, then maximize the sine phase over a single cycle.');
b('B2d','Elevation angle in degrees', [['round(arctan(65/500),2)',7.41,{angle:'degree'}]]);
b('B2e','Differentiate a semicircle', [['d(sqrt(3025-x^2)+65,x)|x=33',-0.75]]);
b('B2f','Tangent from a fixed external point', [['nSolve((sqrt(3025-u^2)+65)/(u-500)=-u/sqrt(3025-u^2),u,0,54)→a:round(a,2)',13],['nSolve((sqrt(3025-u^2)+65)/(u-500)=-u/sqrt(3025-u^2),u,0,54)→a:round(sqrt(3025-a^2)+65,2)',118.44]]);
b('B2g','Read tangent slope as a viewing angle', [['round(arctan(12.9975/sqrt(3025-12.9975^2)),2)',13.67,{angle:'degree'}]]);
b('B2h','Convert an angular interval to time', [['round(30*(90-(13.669-7.406))/360,0)',7]]);
const tri = 'piecewise((t-20)/625,20<=t and t<45,(70-t)/625,45<=t and t<=70,0)';
b('B3a','Sketch a triangular density', [[tri+'|t=45','1/25']], 'The expression checks the peak ordinate. The sketch and endpoint labels are manual.');
b('B3b','Integrate a piecewise density', [['integral((t-20)/625,t,25,45)+integral((70-t)/625,t,45,55)','4/5']], 'Split at the kink to maintain exactness.');
b('B3c','Conditional continuous probability', [['integral((t-20)/625,t,20,25)/(integral((t-20)/625,t,20,45)+integral((70-t)/625,t,45,55))','1/41']]);
b('B3d','Find a quantile of a piecewise model', [['round(20+sqrt(2*625*0.3),4)',39.3649]]);
b('B3ei','Binomial count above a threshold', [['round(binomCdf(7,8/25,4,7),4)',0.1534]]);
b('B3eii','Conditional binomial count', [['round(binomCdf(7,8/25,2,7)/binomCdf(7,8/25,1,7),4)',0.7626]]);
const q = '21*p^2*(1-p)^5+35*p^3*(1-p)^4';
b('B3f','Polynomial form of a binomial probability', [['expand(('+q+')-7*p^2*(1-p)^4*(2*p+3),p)','0']]);
b('B3gi','Optimize the binomial polynomial', [['nSolve(d('+q+',p)=0,p=0.4,0.1,0.9)→a:round(a,4)',0.3539],['nSolve(d('+q+',p)=0,p=0.4,0.1,0.9)→a:round(('+q+')|p=a,4)',0.5665]]);
b('B3gii','Map the optimal probability to a quantile', [['nSolve(d('+q+',p)=0,p=0.4,0.1,0.9)→a:round(70-sqrt(2*625*a),0)',49]]);
b('B4a','Recognize exponential translations', [], 'Identify the horizontal shift from the exponent and the vertical shift from the asymptote.');
b('B4b','Invert an exponential', [['solve(2^(x+1)-2=y,x)','y+2>0 and x=log(y+2, 2)-1']]);
b('B4c','Bounded area between an exponential and its inverse', [['nInt(log(x+2,2)-1-(2^(x+1)-2),x,-1,0)',3-2/Math.log(2)]]);
b('B4d','Reciprocal inverse slopes', [['d(2^(x+1)-2,x)|x=0',2*Math.log(2)],['d(log(x+2,2)-1,x)|x=0',1/(2*Math.log(2))]]);
b('B4e','Match exponential bases', [['ln(2)',Math.log(2)]], 'Use the change of base identity.');
b('B4f','Logarithmic inverse in terms of the rate', [['ln((2*exp(3)-2+2)/2)/3',1]], 'Checks an inverse composition at one parameter and input.');
b('B4gi','Horizontal scaling of an exponential', [], 'Read the reciprocal factor from the argument.');
b('B4gii','Vertical scaling of the inverse', [], 'Read the reciprocal factor multiplying the output.');
b('B4h','Angle between tangent and inverse tangent', [['tan(30)/2',Math.sqrt(3)/6,{angle:'degree'}],['tan(60)/2',Math.sqrt(3)/2,{angle:'degree'}]]);
b('B4ii','Critical parameter for a single intersection', [['solve(2*k=1/(2*k),k)|0<k<2','k=1/2']], 'Tangency on the symmetry line gives the critical slope.');
b('B4iii','Limiting area under an asymptote', [['2*2',4]], 'The numerical area of the limiting square only checks the last step of the limit argument.');

export default rows;

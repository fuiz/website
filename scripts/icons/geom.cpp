// Thin C door to Clipper2: union, difference, intersection, offset.
#include <clipper2/clipper.h>
#include <cstdlib>
using namespace Clipper2Lib;
static Paths64 in(const int64_t*p){Paths64 r;int64_t n=*p++;for(int64_t i=0;i<n;i++){int64_t m=*p++;Path64 q;for(int64_t j=0;j<m;j++){q.push_back(Point64(p[0],p[1]));p+=2;}r.push_back(q);}return r;}
static int64_t* out(const Paths64&r){size_t n=1;for(auto&q:r)n+=1+2*q.size();auto*b=(int64_t*)malloc(n*8);auto*p=b;*p++=r.size();for(auto&q:r){*p++=q.size();for(auto&t:q){*p++=t.x;*p++=t.y;}}return b;}
extern "C"{
int64_t* boolean(int op,const int64_t*a,const int64_t*b){ClipType t=op==0?ClipType::Union:op==1?ClipType::Difference:op==2?ClipType::Intersection:ClipType::Xor;return out(BooleanOp(t,FillRule::NonZero,in(a),in(b)));}
int64_t* evenodd(const int64_t*a){return out(BooleanOp(ClipType::Union,FillRule::EvenOdd,in(a),Paths64()));}
int64_t* offset(const int64_t*a,double d,int join,int end,double tol){return out(InflatePaths(in(a),d,join==0?JoinType::Round:JoinType::Miter,(EndType)end,8.0,tol));}
void release(int64_t*p){free(p);}
}

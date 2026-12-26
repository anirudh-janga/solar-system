// Three.js r184 - Node System

// global
diagnostic( off, derivative_uniformity );


// structs

struct OutputStruct {
	@location( 0 ) color: vec4<f32>
};
var<private> output : OutputStruct;

// uniforms

struct objectStruct {
	nodeUniform0 : mat3x3<f32>,
	nodeUniform2 : mat4x4<f32>,
	nodeUniform3 : vec3<f32>,
	nodeUniform4 : f32,
	nodeUniform5 : f32,
	nodeUniform6 : vec3<f32>,
	nodeUniform7 : vec3<f32>,
	nodeUniform8 : f32,
	nodeUniform9 : f32
};
@binding( 0 ) @group( 1 )
var<uniform> object : objectStruct;

struct renderStruct {
	cameraProjectionMatrix : mat4x4<f32>,
	cameraViewMatrix : mat4x4<f32>,
	cameraPosition : vec3<f32>
};
@binding( 0 ) @group( 0 )
var<uniform> render : renderStruct;

// vars
var<private> DiffuseColor : vec4<f32>;
var<private> moonDir : vec3<f32>;
var<private> normalLocal : vec3<f32>;
var<private> moonGeomNormal : vec3<f32>;
var<private> nodeVar0 : vec3<f32>;
var<private> nodeVar1 : vec3<f32>;
var<private> nodeVar2 : vec3<f32>;
var<private> nodeVar3 : f32;
var<private> nodeVar4 : vec3<f32>;
var<private> nodeVar5 : vec3<f32>;
var<private> nodeVar6 : f32;
var<private> nodeVar7 : f32;
var<private> nodeVar8 : vec2<f32>;
var<private> nodeVar9 : f32;
var<private> nodeVar10 : vec2<f32>;
var<private> nodeVar11 : vec2<f32>;
var<private> nodeVar12 : vec3<f32>;
var<private> nodeVar13 : vec3<f32>;
var<private> nodeVar14 : f32;
var<private> nodeVar15 : f32;
var<private> nodeVar16 : vec2<f32>;
var<private> nodeVar17 : f32;
var<private> nodeVar18 : vec2<f32>;
var<private> nodeVar19 : vec2<f32>;
var<private> nodeVar20 : vec3<f32>;
var<private> nodeVar21 : vec3<f32>;
var<private> nodeVar22 : f32;
var<private> nodeVar23 : f32;
var<private> nodeVar24 : vec2<f32>;
var<private> nodeVar25 : f32;
var<private> nodeVar26 : vec2<f32>;
var<private> nodeVar27 : vec2<f32>;
var<private> nodeVar28 : vec3<f32>;
var<private> nodeVar29 : vec3<f32>;
var<private> nodeVar30 : f32;
var<private> nodeVar31 : f32;
var<private> nodeVar32 : vec2<f32>;
var<private> nodeVar33 : f32;
var<private> nodeVar34 : vec2<f32>;
var<private> nodeVar35 : vec2<f32>;
var<private> nodeVar36 : vec3<f32>;
var<private> nodeVar37 : vec3<f32>;
var<private> nodeVar38 : f32;
var<private> nodeVar39 : f32;
var<private> nodeVar40 : vec2<f32>;
var<private> nodeVar41 : f32;
var<private> nodeVar42 : vec2<f32>;
var<private> nodeVar43 : vec2<f32>;
var<private> nodeVar44 : vec3<f32>;
var<private> nodeVar45 : vec3<f32>;
var<private> nodeVar46 : f32;
var<private> nodeVar47 : f32;
var<private> nodeVar48 : vec2<f32>;
var<private> nodeVar49 : f32;
var<private> nodeVar50 : vec2<f32>;
var<private> nodeVar51 : vec2<f32>;
var<private> nodeVar52 : vec3<f32>;
var<private> nodeVar53 : vec3<f32>;
var<private> nodeVar54 : f32;
var<private> nodeVar55 : f32;
var<private> nodeVar56 : vec2<f32>;
var<private> nodeVar57 : f32;
var<private> nodeVar58 : vec2<f32>;
var<private> nodeVar59 : vec2<f32>;
var<private> nodeVar60 : f32;
var<private> nodeVar61 : f32;
var<private> nodeVar62 : f32;
var<private> nodeVar63 : f32;
var<private> nodeVar64 : f32;
var<private> nodeVar65 : f32;
var<private> nodeVar66 : f32;
var<private> nodeVar67 : f32;
var<private> nodeVar68 : f32;
var<private> nodeVar69 : f32;
var<private> nodeVar70 : f32;
var<private> nodeVar71 : f32;
var<private> nodeVar72 : f32;
var<private> nodeVar73 : f32;
var<private> nodeVar74 : f32;
var<private> nodeVar75 : f32;
var<private> nodeVar76 : f32;
var<private> nodeVar77 : f32;
var<private> nodeVar78 : f32;
var<private> nodeVar79 : f32;
var<private> nodeVar80 : f32;
var<private> nodeVar81 : f32;
var<private> nodeVar82 : f32;
var<private> nodeVar83 : f32;
var<private> nodeVar84 : f32;
var<private> nodeVar85 : f32;
var<private> nodeVar86 : f32;
var<private> nodeVar87 : f32;
var<private> nodeVar88 : f32;
var<private> nodeVar89 : f32;
var<private> nodeVar90 : f32;
var<private> nodeVar91 : f32;
var<private> nodeVar92 : f32;
var<private> nodeVar93 : f32;
var<private> nodeVar94 : vec2<f32>;
var<private> nodeVar95 : vec2<f32>;
var<private> nodeVar96 : vec2<f32>;
var<private> nodeVar97 : vec2<f32>;
var<private> nodeVar98 : vec2<f32>;
var<private> nodeVar99 : vec2<f32>;
var<private> nodeVar100 : vec2<f32>;
var<private> nodeVar101 : f32;
var<private> nodeVar102 : f32;
var<private> nodeVar103 : f32;
var<private> nodeVar104 : f32;
var<private> nodeVar105 : f32;
var<private> nodeVar106 : f32;
var<private> nodeVar107 : f32;
var<private> nodeVar108 : f32;
var<private> nodeVar109 : f32;
var<private> nodeVar110 : vec3<f32>;
var<private> nodeVar111 : f32;
var<private> nodeVar112 : f32;
var<private> nodeVar113 : f32;
var<private> nodeVar114 : f32;
var<private> nodeVar115 : f32;
var<private> nodeVar116 : f32;
var<private> nodeVar117 : f32;
var<private> nodeVar118 : f32;
var<private> nodeVar119 : f32;
var<private> nodeVar120 : f32;
var<private> nodeVar121 : f32;
var<private> nodeVar122 : f32;
var<private> nodeVar123 : vec3<f32>;
var<private> nodeVar124 : f32;
var<private> nodeVar125 : f32;
var<private> nodeVar126 : f32;
var<private> nodeVar127 : f32;
var<private> nodeVar128 : f32;
var<private> nodeVar129 : f32;
var<private> nodeVar130 : f32;
var<private> nodeVar131 : f32;
var<private> nodeVar132 : f32;
var<private> nodeVar133 : vec3<f32>;
var<private> nodeVar134 : f32;
var<private> nodeVar135 : f32;
var<private> nodeVar136 : f32;
var<private> nodeVar137 : f32;
var<private> nodeVar138 : f32;
var<private> nodeVar139 : f32;
var<private> nodeVar140 : f32;
var<private> nodeVar141 : f32;
var<private> nodeVar142 : f32;
var<private> nodeVar143 : vec3<f32>;
var<private> nodeVar144 : f32;
var<private> nodeVar145 : f32;
var<private> nodeVar146 : f32;
var<private> nodeVar147 : f32;
var<private> nodeVar148 : f32;
var<private> nodeVar149 : f32;
var<private> nodeVar150 : f32;
var<private> nodeVar151 : vec3<f32>;
var<private> nodeVar152 : vec3<f32>;
var<private> nodeVar153 : f32;
var<private> nodeVar154 : f32;
var<private> nodeVar155 : vec3<f32>;
var<private> nodeVar156 : vec3<f32>;
var<private> nodeVar157 : f32;
var<private> nodeVar158 : f32;
var<private> nodeVar159 : f32;
var<private> nodeVar160 : vec3<f32>;
var<private> nodeVar161 : f32;
var<private> nodeVar162 : vec3<f32>;
var<private> nodeVar163 : vec3<f32>;
var<private> nodeVar164 : vec3<f32>;
var<private> nodeVar165 : vec3<f32>;
var<private> nodeVar166 : f32;
var<private> nodeVar167 : f32;
var<private> nodeVar168 : f32;
var<private> nodeVar169 : f32;
var<private> nodeVar170 : f32;
var<private> nodeVar171 : f32;
var<private> nodeVar172 : f32;
var<private> nodeVar173 : f32;
var<private> nodeVar174 : f32;
var<private> nodeVar175 : f32;
var<private> nodeVar176 : f32;
var<private> nodeVar177 : f32;
var<private> nodeVar178 : f32;
var<private> nodeVar179 : f32;
var<private> nodeVar180 : f32;
var<private> nodeVar181 : f32;
var<private> nodeVar182 : f32;
var<private> nodeVar183 : f32;
var<private> nodeVar184 : f32;
var<private> nodeVar185 : f32;
var<private> nodeVar186 : f32;
var<private> nodeVar187 : f32;
var<private> nodeVar188 : f32;
var<private> nodeVar189 : f32;
var<private> nodeVar190 : f32;
var<private> nodeVar191 : f32;
var<private> nodeVar192 : f32;
var<private> nodeVar193 : f32;
var<private> nodeVar194 : f32;
var<private> nodeVar195 : f32;
var<private> nodeVar196 : f32;
var<private> nodeVar197 : f32;
var<private> nodeVar198 : f32;
var<private> nodeVar199 : f32;
var<private> nodeVar200 : f32;
var<private> nodeVar201 : f32;
var<private> nodeVar202 : f32;
var<private> nodeVar203 : vec3<f32>;
var<private> nodeVar204 : f32;
var<private> nodeVar205 : f32;
var<private> nodeVar206 : f32;
var<private> nodeVar207 : f32;
var<private> nodeVar208 : f32;
var<private> nodeVar209 : f32;
var<private> nodeVar210 : f32;
var<private> nodeVar211 : f32;
var<private> nodeVar212 : f32;
var<private> nodeVar213 : f32;
var<private> nodeVar214 : f32;
var<private> nodeVar215 : f32;
var<private> nodeVar216 : f32;
var<private> nodeVar217 : f32;
var<private> nodeVar218 : f32;
var<private> nodeVar219 : f32;
var<private> nodeVar220 : f32;
var<private> nodeVar221 : f32;
var<private> nodeVar222 : f32;
var<private> nodeVar223 : f32;
var<private> nodeVar224 : f32;
var<private> nodeVar225 : f32;
var<private> nodeVar226 : f32;
var<private> nodeVar227 : f32;
var<private> nodeVar228 : f32;
var<private> nodeVar229 : f32;
var<private> nodeVar230 : f32;
var<private> nodeVar231 : f32;
var<private> nodeVar232 : f32;
var<private> nodeVar233 : f32;
var<private> nodeVar234 : f32;
var<private> nodeVar235 : f32;
var<private> nodeVar236 : f32;
var<private> nodeVar237 : f32;
var<private> nodeVar238 : f32;
var<private> nodeVar239 : f32;
var<private> nodeVar240 : f32;
var<private> nodeVar241 : f32;
var<private> nodeVar242 : f32;
var<private> nodeVar243 : f32;
var<private> nodeVar244 : f32;
var<private> nodeVar245 : f32;
var<private> nodeVar246 : f32;
var<private> nodeVar247 : f32;
var<private> nodeVar248 : f32;
var<private> nodeVar249 : f32;
var<private> nodeVar250 : f32;
var<private> nodeVar251 : f32;
var<private> nodeVar252 : f32;
var<private> nodeVar253 : f32;
var<private> nodeVar254 : f32;
var<private> nodeVar255 : f32;
var<private> nodeVar256 : f32;
var<private> nodeVar257 : f32;
var<private> nodeVar258 : f32;
var<private> nodeVar259 : f32;
var<private> nodeVar260 : f32;
var<private> nodeVar261 : f32;
var<private> nodeVar262 : f32;
var<private> nodeVar263 : f32;
var<private> nodeVar264 : f32;
var<private> nodeVar265 : f32;
var<private> nodeVar266 : f32;
var<private> nodeVar267 : f32;
var<private> nodeVar268 : f32;
var<private> nodeVar269 : f32;
var<private> nodeVar270 : f32;
var<private> nodeVar271 : f32;
var<private> nodeVar272 : f32;
var<private> nodeVar273 : f32;
var<private> nodeVar274 : f32;
var<private> nodeVar275 : f32;
var<private> nodeVar276 : f32;
var<private> nodeVar277 : f32;
var<private> Output : vec4<f32>;
var<private> nodeVar278 : vec4<f32>;

// codes
fn hash33 ( pIn : vec3<f32> ) -> vec3<f32> {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;

	nodeVar0 = fract( ( pIn * vec3<f32>( 0.1031, 0.103, 0.0973 ) ) );
	nodeVar1 = ( nodeVar0 + vec3<f32>( dot( nodeVar0, ( vec3<f32>( nodeVar0.y, nodeVar0.x, nodeVar0.z ) + vec3<f32>( 33.33 ) ) ) ) );

	return fract( ( vec3<f32>( ( nodeVar1.x + nodeVar1.y ), ( nodeVar1.x + nodeVar1.z ), ( nodeVar1.y + nodeVar1.z ) ) * vec3<f32>( nodeVar1.z, nodeVar1.y, nodeVar1.x ) ) );

}

fn gradNoise3D ( p : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;
	var nodeVar2 : vec3<f32>;

	nodeVar0 = floor( p );
	nodeVar1 = fract( p );
	nodeVar2 = ( ( ( nodeVar1 * nodeVar1 ) * nodeVar1 ) * ( ( nodeVar1 * ( ( nodeVar1 * vec3<f32>( 6.0 ) ) - vec3<f32>( 15.0 ) ) ) + vec3<f32>( 10.0 ) ) );

	return clamp( ( ( mix( mix( mix( dot( ( ( hash33( nodeVar0 ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), nodeVar1 ), dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 1.0, 0.0, 0.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 1.0, 0.0, 0.0 ) ) ), nodeVar2.x ), mix( dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 0.0, 1.0, 0.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 0.0, 1.0, 0.0 ) ) ), dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 1.0, 1.0, 0.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 1.0, 1.0, 0.0 ) ) ), nodeVar2.x ), nodeVar2.y ), mix( mix( dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 0.0, 0.0, 1.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 0.0, 0.0, 1.0 ) ) ), dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 1.0, 0.0, 1.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 1.0, 0.0, 1.0 ) ) ), nodeVar2.x ), mix( dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 0.0, 1.0, 1.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 0.0, 1.0, 1.0 ) ) ), dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 1.0, 1.0, 1.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 1.0, 1.0, 1.0 ) ) ), nodeVar2.x ), nodeVar2.y ), nodeVar2.z ) * 0.62 ) + 0.5 ), 0.0, 1.0 );

}

fn fbm3D_2 ( pIn : vec3<f32> ) -> f32 {

	


	return ( ( ( 0.0 + ( gradNoise3D( pIn ) * 0.5 ) ) + ( gradNoise3D( ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) ) ) * 0.25 ) ) / 0.75 );

}

fn craterField3D ( p : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;
	var nodeVar2 : vec3<f32>;
	var nodeVar3 : f32;
	var nodeVar4 : f32;
	var nodeVar5 : f32;
	var nodeVar6 : f32;
	var nodeVar7 : vec3<f32>;
	var nodeVar8 : vec3<f32>;
	var nodeVar9 : f32;
	var nodeVar10 : f32;
	var nodeVar11 : f32;
	var nodeVar12 : f32;
	var nodeVar13 : vec3<f32>;
	var nodeVar14 : vec3<f32>;
	var nodeVar15 : f32;
	var nodeVar16 : f32;
	var nodeVar17 : f32;
	var nodeVar18 : f32;
	var nodeVar19 : vec3<f32>;
	var nodeVar20 : vec3<f32>;
	var nodeVar21 : f32;
	var nodeVar22 : f32;
	var nodeVar23 : f32;
	var nodeVar24 : f32;
	var nodeVar25 : vec3<f32>;
	var nodeVar26 : vec3<f32>;
	var nodeVar27 : f32;
	var nodeVar28 : f32;
	var nodeVar29 : f32;
	var nodeVar30 : f32;
	var nodeVar31 : vec3<f32>;
	var nodeVar32 : vec3<f32>;
	var nodeVar33 : f32;
	var nodeVar34 : f32;
	var nodeVar35 : f32;
	var nodeVar36 : f32;
	var nodeVar37 : vec3<f32>;
	var nodeVar38 : vec3<f32>;
	var nodeVar39 : f32;
	var nodeVar40 : f32;
	var nodeVar41 : f32;
	var nodeVar42 : f32;
	var nodeVar43 : vec3<f32>;
	var nodeVar44 : vec3<f32>;
	var nodeVar45 : f32;
	var nodeVar46 : f32;
	var nodeVar47 : f32;
	var nodeVar48 : f32;

	nodeVar0 = floor( ( p - vec3<f32>( 0.5 ) ) );
	nodeVar1 = ( nodeVar0 + vec3<f32>( 0.0, 0.0, 0.0 ) );
	nodeVar2 = hash33( ( nodeVar1 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar3 = mix( 0.1, 0.44, ( nodeVar2.y * nodeVar2.y ) );
	nodeVar4 = clamp( ( length( ( p - ( nodeVar1 + ( ( hash33( nodeVar1 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar3 ), 0.0, 1.5 );
	nodeVar5 = clamp( nodeVar4, 0.0, 1.0 );
	nodeVar6 = clamp( ( 1.0 - ( abs( ( nodeVar4 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar7 = ( nodeVar0 + vec3<f32>( 1.0, 0.0, 0.0 ) );
	nodeVar8 = hash33( ( nodeVar7 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar9 = mix( 0.1, 0.44, ( nodeVar8.y * nodeVar8.y ) );
	nodeVar10 = clamp( ( length( ( p - ( nodeVar7 + ( ( hash33( nodeVar7 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar9 ), 0.0, 1.5 );
	nodeVar11 = clamp( nodeVar10, 0.0, 1.0 );
	nodeVar12 = clamp( ( 1.0 - ( abs( ( nodeVar10 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar13 = ( nodeVar0 + vec3<f32>( 0.0, 1.0, 0.0 ) );
	nodeVar14 = hash33( ( nodeVar13 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar15 = mix( 0.1, 0.44, ( nodeVar14.y * nodeVar14.y ) );
	nodeVar16 = clamp( ( length( ( p - ( nodeVar13 + ( ( hash33( nodeVar13 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar15 ), 0.0, 1.5 );
	nodeVar17 = clamp( nodeVar16, 0.0, 1.0 );
	nodeVar18 = clamp( ( 1.0 - ( abs( ( nodeVar16 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar19 = ( nodeVar0 + vec3<f32>( 1.0, 1.0, 0.0 ) );
	nodeVar20 = hash33( ( nodeVar19 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar21 = mix( 0.1, 0.44, ( nodeVar20.y * nodeVar20.y ) );
	nodeVar22 = clamp( ( length( ( p - ( nodeVar19 + ( ( hash33( nodeVar19 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar21 ), 0.0, 1.5 );
	nodeVar23 = clamp( nodeVar22, 0.0, 1.0 );
	nodeVar24 = clamp( ( 1.0 - ( abs( ( nodeVar22 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar25 = ( nodeVar0 + vec3<f32>( 0.0, 0.0, 1.0 ) );
	nodeVar26 = hash33( ( nodeVar25 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar27 = mix( 0.1, 0.44, ( nodeVar26.y * nodeVar26.y ) );
	nodeVar28 = clamp( ( length( ( p - ( nodeVar25 + ( ( hash33( nodeVar25 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar27 ), 0.0, 1.5 );
	nodeVar29 = clamp( nodeVar28, 0.0, 1.0 );
	nodeVar30 = clamp( ( 1.0 - ( abs( ( nodeVar28 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar31 = ( nodeVar0 + vec3<f32>( 1.0, 0.0, 1.0 ) );
	nodeVar32 = hash33( ( nodeVar31 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar33 = mix( 0.1, 0.44, ( nodeVar32.y * nodeVar32.y ) );
	nodeVar34 = clamp( ( length( ( p - ( nodeVar31 + ( ( hash33( nodeVar31 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar33 ), 0.0, 1.5 );
	nodeVar35 = clamp( nodeVar34, 0.0, 1.0 );
	nodeVar36 = clamp( ( 1.0 - ( abs( ( nodeVar34 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar37 = ( nodeVar0 + vec3<f32>( 0.0, 1.0, 1.0 ) );
	nodeVar38 = hash33( ( nodeVar37 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar39 = mix( 0.1, 0.44, ( nodeVar38.y * nodeVar38.y ) );
	nodeVar40 = clamp( ( length( ( p - ( nodeVar37 + ( ( hash33( nodeVar37 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar39 ), 0.0, 1.5 );
	nodeVar41 = clamp( nodeVar40, 0.0, 1.0 );
	nodeVar42 = clamp( ( 1.0 - ( abs( ( nodeVar40 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar43 = ( nodeVar0 + vec3<f32>( 1.0, 1.0, 1.0 ) );
	nodeVar44 = hash33( ( nodeVar43 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar45 = mix( 0.1, 0.44, ( nodeVar44.y * nodeVar44.y ) );
	nodeVar46 = clamp( ( length( ( p - ( nodeVar43 + ( ( hash33( nodeVar43 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar45 ), 0.0, 1.5 );
	nodeVar47 = clamp( nodeVar46, 0.0, 1.0 );
	nodeVar48 = clamp( ( 1.0 - ( abs( ( nodeVar46 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );

	return clamp( ( ( ( ( ( ( ( ( 0.0 + ( ( ( ( ( ( nodeVar5 * nodeVar5 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar2.z ) ) + ( ( ( nodeVar6 * nodeVar6 ) * ( 3.0 - ( nodeVar6 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar2.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar2.x ) ) * ( nodeVar3 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar11 * nodeVar11 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar8.z ) ) + ( ( ( nodeVar12 * nodeVar12 ) * ( 3.0 - ( nodeVar12 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar8.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar8.x ) ) * ( nodeVar9 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar17 * nodeVar17 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar14.z ) ) + ( ( ( nodeVar18 * nodeVar18 ) * ( 3.0 - ( nodeVar18 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar14.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar14.x ) ) * ( nodeVar15 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar23 * nodeVar23 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar20.z ) ) + ( ( ( nodeVar24 * nodeVar24 ) * ( 3.0 - ( nodeVar24 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar20.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar20.x ) ) * ( nodeVar21 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar29 * nodeVar29 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar26.z ) ) + ( ( ( nodeVar30 * nodeVar30 ) * ( 3.0 - ( nodeVar30 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar26.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar26.x ) ) * ( nodeVar27 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar35 * nodeVar35 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar32.z ) ) + ( ( ( nodeVar36 * nodeVar36 ) * ( 3.0 - ( nodeVar36 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar32.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar32.x ) ) * ( nodeVar33 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar41 * nodeVar41 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar38.z ) ) + ( ( ( nodeVar42 * nodeVar42 ) * ( 3.0 - ( nodeVar42 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar38.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar38.x ) ) * ( nodeVar39 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar47 * nodeVar47 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar44.z ) ) + ( ( ( nodeVar48 * nodeVar48 ) * ( 3.0 - ( nodeVar48 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar44.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar44.x ) ) * ( nodeVar45 / 0.28 ) ) ), -0.75, 0.45 );

}

fn fbm3D_4 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;

	nodeVar0 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );
	nodeVar1 = ( ( vec3<f32>( ( ( nodeVar0.y * 0.8 ) + ( nodeVar0.z * 0.6 ) ), ( ( ( nodeVar0.x * -0.8 ) + ( nodeVar0.y * 0.36 ) ) - ( nodeVar0.z * 0.48 ) ), ( ( ( nodeVar0.x * -0.6 ) - ( nodeVar0.y * 0.48 ) ) + ( nodeVar0.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );

	return ( ( ( ( ( 0.0 + ( gradNoise3D( pIn ) * 0.5 ) ) + ( gradNoise3D( nodeVar0 ) * 0.25 ) ) + ( gradNoise3D( nodeVar1 ) * 0.125 ) ) + ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar1.y * 0.8 ) + ( nodeVar1.z * 0.6 ) ), ( ( ( nodeVar1.x * -0.8 ) + ( nodeVar1.y * 0.36 ) ) - ( nodeVar1.z * 0.48 ) ), ( ( ( nodeVar1.x * -0.6 ) - ( nodeVar1.y * 0.48 ) ) + ( nodeVar1.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) ) ) * 0.0625 ) ) / 0.9375 );

}

fn fbm3D_3 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;

	nodeVar0 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );

	return ( ( ( ( 0.0 + ( gradNoise3D( pIn ) * 0.5 ) ) + ( gradNoise3D( nodeVar0 ) * 0.25 ) ) + ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar0.y * 0.8 ) + ( nodeVar0.z * 0.6 ) ), ( ( ( nodeVar0.x * -0.8 ) + ( nodeVar0.y * 0.36 ) ) - ( nodeVar0.z * 0.48 ) ), ( ( ( nodeVar0.x * -0.6 ) - ( nodeVar0.y * 0.48 ) ) + ( nodeVar0.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) ) ) * 0.125 ) ) / 0.875 );

}

fn ridgedFbm3D_3 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : f32;
	var nodeVar1 : f32;
	var nodeVar2 : vec3<f32>;
	var nodeVar3 : f32;
	var nodeVar4 : f32;
	var nodeVar5 : f32;
	var nodeVar6 : f32;

	nodeVar0 = ( ( gradNoise3D( pIn ) * 2.0 ) - 1.0 );
	nodeVar1 = clamp( ( ( 1.025 - sqrt( ( ( nodeVar0 * nodeVar0 ) + 0.06 ) ) ) / 0.78 ), 0.0, 1.0 );
	nodeVar2 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.07 ) ) + vec3<f32>( 13.1, -7.4, 21.8 ) );
	nodeVar3 = ( ( gradNoise3D( nodeVar2 ) * 2.0 ) - 1.0 );
	nodeVar4 = clamp( ( ( 1.025 - sqrt( ( ( nodeVar3 * nodeVar3 ) + 0.06 ) ) ) / 0.78 ), 0.0, 1.0 );
	nodeVar5 = ( ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar2.y * 0.8 ) + ( nodeVar2.z * 0.6 ) ), ( ( ( nodeVar2.x * -0.8 ) + ( nodeVar2.y * 0.36 ) ) - ( nodeVar2.z * 0.48 ) ), ( ( ( nodeVar2.x * -0.6 ) - ( nodeVar2.y * 0.48 ) ) + ( nodeVar2.z * 0.64 ) ) ) * vec3<f32>( 2.07 ) ) + vec3<f32>( 13.1, -7.4, 21.8 ) ) ) * 2.0 ) - 1.0 );
	nodeVar6 = clamp( ( ( 1.025 - sqrt( ( ( nodeVar5 * nodeVar5 ) + 0.06 ) ) ) / 0.78 ), 0.0, 1.0 );

	return ( ( ( ( 0.0 + ( ( nodeVar1 * nodeVar1 ) * 0.5 ) ) + ( ( nodeVar4 * nodeVar4 ) * 0.25 ) ) + ( ( nodeVar6 * nodeVar6 ) * 0.125 ) ) / 0.875 );

}



@fragment
fn main( @location( 0 ) positionLocal : vec3<f32>,
	@location( 1 ) v_positionWorld : vec3<f32>,
	@location( 2 ) nodeVarying5 : vec3<f32> ) -> OutputStruct {

	// flow
	// code

	moonDir = normalize( positionLocal );
	normalLocal = nodeVarying5;
	moonGeomNormal = normalize( normalLocal );
	nodeVar0 = ( moonDir * vec3<f32>( 1737.4 ) );
	nodeVar1 = dpdx( nodeVar0 );
	nodeVar2 = - dpdy( nodeVar0 );
	nodeVar3 = max( length( nodeVar1 ), length( nodeVar2 ) );
	nodeVar4 = vec3<f32>( ( ( nodeVar0.y * 0.8 ) + ( nodeVar0.z * 0.6 ) ), ( ( nodeVar0.z * 0.8 ) - ( nodeVar0.y * 0.6 ) ), nodeVar0.x );
	nodeVar5 = ( ( nodeVar4 / vec3<f32>( 210.0 ) ) + vec3<f32>( 8.2, -4.1, 3.7 ) );
	nodeVar6 = ( fbm3D_2( ( nodeVar5 * vec3<f32>( 2.7 ) ) ) - 0.5 );
	nodeVar7 = craterField3D( ( ( nodeVar5 + vec3<f32>( ( nodeVar6 * 0.055 ) ) ) * vec3<f32>( 1.0 ) ) );
	nodeVar8 = ( vec2<f32>( ( nodeVar7 * 0.17 ), ( nodeVar6 * 0.024 ) ) * vec2<f32>( 210.0 ) );
	nodeVar9 = ( 1.0 - smoothstep( 11.666666666666666, 30.0, nodeVar3 ) );
	nodeVar10 = dpdx( nodeVar8 );
	nodeVar11 = - dpdy( nodeVar8 );
	nodeVar12 = vec3<f32>( ( ( nodeVar4.y * 0.8 ) + ( nodeVar4.z * 0.6 ) ), ( ( nodeVar4.z * 0.8 ) - ( nodeVar4.y * 0.6 ) ), nodeVar4.x );
	nodeVar13 = ( ( nodeVar12 / vec3<f32>( 64.0 ) ) + vec3<f32>( 8.2, -4.1, 3.7 ) );
	nodeVar14 = ( fbm3D_2( ( nodeVar13 * vec3<f32>( 2.7 ) ) ) - 0.5 );
	nodeVar15 = craterField3D( ( ( nodeVar13 + vec3<f32>( ( nodeVar14 * 0.055 ) ) ) * vec3<f32>( 1.0 ) ) );
	nodeVar16 = ( vec2<f32>( ( nodeVar15 * 0.17 ), ( nodeVar14 * 0.024 ) ) * vec2<f32>( 64.0 ) );
	nodeVar17 = ( 1.0 - smoothstep( 3.5555555555555554, 9.142857142857142, nodeVar3 ) );
	nodeVar18 = dpdx( nodeVar16 );
	nodeVar19 = - dpdy( nodeVar16 );
	nodeVar20 = vec3<f32>( ( ( nodeVar12.y * 0.8 ) + ( nodeVar12.z * 0.6 ) ), ( ( nodeVar12.z * 0.8 ) - ( nodeVar12.y * 0.6 ) ), nodeVar12.x );
	nodeVar21 = ( ( nodeVar20 / vec3<f32>( 19.0 ) ) + vec3<f32>( 8.2, -4.1, 3.7 ) );
	nodeVar22 = ( fbm3D_2( ( nodeVar21 * vec3<f32>( 2.7 ) ) ) - 0.5 );
	nodeVar23 = craterField3D( ( ( nodeVar21 + vec3<f32>( ( nodeVar22 * 0.055 ) ) ) * vec3<f32>( 1.0 ) ) );
	nodeVar24 = ( vec2<f32>( ( nodeVar23 * 0.17 ), ( nodeVar22 * 0.024 ) ) * vec2<f32>( 19.0 ) );
	nodeVar25 = ( 1.0 - smoothstep( 1.0555555555555556, 2.7142857142857144, nodeVar3 ) );
	nodeVar26 = dpdx( nodeVar24 );
	nodeVar27 = - dpdy( nodeVar24 );
	nodeVar28 = vec3<f32>( ( ( nodeVar20.y * 0.8 ) + ( nodeVar20.z * 0.6 ) ), ( ( nodeVar20.z * 0.8 ) - ( nodeVar20.y * 0.6 ) ), nodeVar20.x );
	nodeVar29 = ( ( nodeVar28 / vec3<f32>( 5.6 ) ) + vec3<f32>( 8.2, -4.1, 3.7 ) );
	nodeVar30 = ( fbm3D_2( ( nodeVar29 * vec3<f32>( 2.7 ) ) ) - 0.5 );
	nodeVar31 = craterField3D( ( ( nodeVar29 + vec3<f32>( ( nodeVar30 * 0.055 ) ) ) * vec3<f32>( 1.0 ) ) );
	nodeVar32 = ( vec2<f32>( ( nodeVar31 * 0.17 ), ( nodeVar30 * 0.024 ) ) * vec2<f32>( 5.6 ) );
	nodeVar33 = ( 1.0 - smoothstep( 0.3111111111111111, 0.7999999999999999, nodeVar3 ) );
	nodeVar34 = dpdx( nodeVar32 );
	nodeVar35 = - dpdy( nodeVar32 );
	nodeVar36 = vec3<f32>( ( ( nodeVar28.y * 0.8 ) + ( nodeVar28.z * 0.6 ) ), ( ( nodeVar28.z * 0.8 ) - ( nodeVar28.y * 0.6 ) ), nodeVar28.x );
	nodeVar37 = ( ( nodeVar36 / vec3<f32>( 1.7 ) ) + vec3<f32>( 8.2, -4.1, 3.7 ) );
	nodeVar38 = ( fbm3D_2( ( nodeVar37 * vec3<f32>( 2.7 ) ) ) - 0.5 );
	nodeVar39 = craterField3D( ( ( nodeVar37 + vec3<f32>( ( nodeVar38 * 0.055 ) ) ) * vec3<f32>( 1.0 ) ) );
	nodeVar40 = ( vec2<f32>( ( nodeVar39 * 0.17 ), ( nodeVar38 * 0.024 ) ) * vec2<f32>( 1.7 ) );
	nodeVar41 = ( 1.0 - smoothstep( 0.09444444444444444, 0.24285714285714285, nodeVar3 ) );
	nodeVar42 = dpdx( nodeVar40 );
	nodeVar43 = - dpdy( nodeVar40 );
	nodeVar44 = vec3<f32>( ( ( nodeVar36.y * 0.8 ) + ( nodeVar36.z * 0.6 ) ), ( ( nodeVar36.z * 0.8 ) - ( nodeVar36.y * 0.6 ) ), nodeVar36.x );
	nodeVar45 = ( ( nodeVar44 / vec3<f32>( 0.5 ) ) + vec3<f32>( 8.2, -4.1, 3.7 ) );
	nodeVar46 = ( fbm3D_2( ( nodeVar45 * vec3<f32>( 2.7 ) ) ) - 0.5 );
	nodeVar47 = craterField3D( ( ( nodeVar45 + vec3<f32>( ( nodeVar46 * 0.055 ) ) ) * vec3<f32>( 1.0 ) ) );
	nodeVar48 = ( vec2<f32>( ( nodeVar47 * 0.17 ), ( nodeVar46 * 0.024 ) ) * vec2<f32>( 0.5 ) );
	nodeVar49 = ( 1.0 - smoothstep( 0.027777777777777776, 0.07142857142857142, nodeVar3 ) );
	nodeVar50 = dpdx( nodeVar48 );
	nodeVar51 = - dpdy( nodeVar48 );
	nodeVar52 = vec3<f32>( ( ( nodeVar44.y * 0.8 ) + ( nodeVar44.z * 0.6 ) ), ( ( nodeVar44.z * 0.8 ) - ( nodeVar44.y * 0.6 ) ), nodeVar44.x );
	nodeVar53 = ( ( nodeVar52 / vec3<f32>( 0.15 ) ) + vec3<f32>( 8.2, -4.1, 3.7 ) );
	nodeVar54 = ( fbm3D_2( ( nodeVar53 * vec3<f32>( 2.7 ) ) ) - 0.5 );
	nodeVar55 = craterField3D( ( ( nodeVar53 + vec3<f32>( ( nodeVar54 * 0.055 ) ) ) * vec3<f32>( 1.0 ) ) );
	nodeVar56 = ( vec2<f32>( ( nodeVar55 * 0.17 ), ( nodeVar54 * 0.024 ) ) * vec2<f32>( 0.15 ) );
	nodeVar57 = ( 1.0 - smoothstep( 0.008333333333333333, 0.02142857142857143, nodeVar3 ) );
	nodeVar58 = dpdx( nodeVar56 );
	nodeVar59 = - dpdy( nodeVar56 );
	nodeVar60 = fbm3D_4( ( ( moonDir * vec3<f32>( 3.4 ) ) + vec3<f32>( 1.7, -2.3, 0.9 ) ) );
	nodeVar61 = fbm3D_4( ( ( moonDir * vec3<f32>( 9.5 ) ) + vec3<f32>( -3.1, 2.4, -1.8 ) ) );
	nodeVar62 = fbm3D_3( ( moonDir * vec3<f32>( 24.0 ) ) );
	nodeVar63 = ( fbm3D_2( ( moonDir * vec3<f32>( 82.0 ) ) ) - 0.5 );
	nodeVar64 = ( nodeVar60 - 0.5 );
	nodeVar65 = ( nodeVar61 - 0.5 );
	nodeVar66 = ( ( ( nodeVar64 * 0.28 ) + ( nodeVar65 * 0.17 ) ) + ( ( fbm3D_3( ( moonDir * vec3<f32>( 37.0 ) ) ) - 0.5 ) * 0.115 ) );
	nodeVar67 = dot( moonDir, vec3<f32>( 0.6125725433020577, -0.10119105118993994, 0.7839102310542475 ) );
	nodeVar68 = smoothstep( 0.9995943271792442, 0.99980467545871, nodeVar67 );
	nodeVar69 = dot( moonDir, vec3<f32>( 0.8663535526438484, -0.06042939721852186, 0.49576184783945265 ) );
	nodeVar70 = smoothstep( 0.9997390762085346, 0.9998743712182627, nodeVar69 );
	nodeVar71 = dot( moonDir, vec3<f32>( -0.5895456822626278, 0.7288082127103772, -0.34824485295751056 ) );
	nodeVar72 = smoothstep( 0.9986538275050568, 0.999351788210833, nodeVar71 );
	nodeVar73 = max( max( max( clamp( ( max( max( max( max( max( max( max( max( max( max( max( max( max( max( 0.0, smoothstep( 0.8226158335968314, 0.9169613057199983, ( dot( moonDir, vec3<f32>( 0.513580117885745, -0.7818510071156102, 0.35347484377925714 ) ) + ( nodeVar66 * 0.5141359916531132 ) ) ) ), smoothstep( 0.9283676020599642, 0.9668000698631323, ( dot( moonDir, vec3<f32>( 0.7945003350086781, -0.2114001936457227, 0.5692795234308442 ) ) + ( nodeVar66 * 0.3334870921408144 ) ) ) ), smoothstep( 0.9949239801519115, 0.9976616318962641, ( dot( moonDir, vec3<f32>( 0.6123033245518013, -0.3752199598660443, 0.6959127965923143 ) ) + ( nodeVar66 * 0.08987854919801104 ) ) ) ), smoothstep( 0.9697967954944373, 0.9860546133782045, ( dot( moonDir, vec3<f32>( 0.8431875756001975, 0.28049117370213383, 0.45864955448431494 ) ) + ( nodeVar66 * 0.21822962308086932 ) ) ) ), smoothstep( 0.9610554383107709, 0.9820042351172703, ( dot( moonDir, vec3<f32>( 0.8499629697889163, 0.5066796198981881, 0.1443562010009732 ) ) + ( nodeVar66 * 0.24740395925452294 ) ) ) ), smoothstep( 0.9859211602132415, 0.9935090342861344, ( dot( moonDir, vec3<f32>( 0.49315042168609224, 0.8239943108673974, 0.2789911060392292 ) ) + ( nodeVar66 * 0.14943813247359922 ) ) ) ), smoothstep( 0.9724677532855642, 0.9872909316783917, ( dot( moonDir, vec3<f32>( 0.5865357784259614, 0.798471705212577, -0.13571557243430438 ) ) + ( nodeVar66 * 0.20845989984609956 ) ) ) ), smoothstep( 0.9877320461673256, 0.9943448581575165, ( dot( moonDir, vec3<f32>( 0.7943401728357757, 0.5479785802591727, -0.2621891786408647 ) ) + ( nodeVar66 * 0.1395431146442365 ) ) ) ), smoothstep( 0.995471901411827, 0.9979141455350837, ( dot( moonDir, vec3<f32>( 0.9712585265732305, 0.06110640701662493, 0.23004973718810443 ) ) + ( nodeVar66 * 0.08489768280241602 ) ) ) ), smoothstep( 0.9697967954944373, 0.9860546133782045, ( dot( moonDir, vec3<f32>( 0.8937129507243595, -0.278360586569688, -0.35184164840470183 ) ) + ( nodeVar66 * 0.21822962308086932 ) ) ) ), smoothstep( 0.9877320461673256, 0.9943448581575165, ( dot( moonDir, vec3<f32>( 0.7111533622982648, -0.5677062706956183, -0.414693242656239 ) ) + ( nodeVar66 * 0.1395431146442365 ) ) ) ), smoothstep( 0.9797474525626424, 0.9906574635158334, ( dot( moonDir, vec3<f32>( 0.5358267949789965, 0.0, 0.8443279255020151 ) ) + ( nodeVar66 * 0.17902957342582418 ) ) ) ), smoothstep( 0.997742929572561, 0.9989605001432639, ( dot( moonDir, vec3<f32>( 0.3682250270078529, -0.9253086322367035, -0.09063258019778016 ) ) + ( nodeVar66 * 0.059964006479444595 ) ) ) ), smoothstep( 0.9859211602132415, 0.9935090342861344, ( dot( moonDir, vec3<f32>( -0.07704580680976818, -0.9371263017596899, -0.3403795502130501 ) ) + ( nodeVar66 * 0.14943813247359922 ) ) ) ) * ( ( 1.0 - ( smoothstep( 0.62, 0.84, ( nodeVar65 + 0.5 ) ) * 0.45 ) ) - ( smoothstep( 0.58, 0.82, ( nodeVar64 + 0.5 ) ) * 0.16 ) ) ), 0.0, 1.0 ), nodeVar68 ), nodeVar70 ), nodeVar72 );
	nodeVar74 = dot( moonDir, vec3<f32>( 0.7138630516391691, -0.14160766325447866, -0.6858183529273761 ) );
	nodeVar75 = dot( moonDir, vec3<f32>( 0.9260067033879602, -0.33850385407484473, 0.1671129140941497 ) );
	nodeVar76 = dot( moonDir, vec3<f32>( 0.7800040959090812, -0.6096252536885977, 0.14124680679636656 ) );
	nodeVar77 = dot( moonDir, vec3<f32>( 0.6185882026477894, -0.6748340650514321, 0.40242716134865575 ) );
	nodeVar78 = dot( moonDir, vec3<f32>( 0.949441908648309, -0.19006188878147298, 0.24987304883695452 ) );
	nodeVar79 = dot( moonDir, vec3<f32>( 0.9867386058466364, -0.031699079023167806, -0.15919199766608666 ) );
	nodeVar80 = dot( moonDir, vec3<f32>( 0.9716130613516714, -0.04836976350637414, -0.23157811854570956 ) );
	nodeVar81 = dot( moonDir, vec3<f32>( 0.9491057390193244, -0.03198258625365083, -0.3133295554797059 ) );
	nodeVar82 = dot( moonDir, vec3<f32>( 0.9784181324108586, 0.06858926402747678, -0.19491913972162048 ) );
	nodeVar83 = dot( moonDir, vec3<f32>( 0.8787963673539254, 0.4339465952261929, -0.19851271298619488 ) );
	nodeVar84 = dot( moonDir, vec3<f32>( 0.5035983374411606, -0.13239842082012937, -0.8537326119405507 ) );
	nodeVar85 = dot( moonDir, vec3<f32>( 0.36714903105107494, -0.9254244988579534, -0.09376079090836643 ) );
	nodeVar86 = dot( moonDir, vec3<f32>( 0.47842126351195013, 0.8645176357069249, -0.15402062255210452 ) );
	nodeVar87 = dot( moonDir, vec3<f32>( 0.44101261293449495, 0.7884527637329553, -0.4287774651197913 ) );
	nodeVar88 = dot( moonDir, vec3<f32>( -0.9208095808330774, -0.3831074894730295, -0.07306413179998017 ) );
	nodeVar89 = dot( moonDir, vec3<f32>( -0.6245190881059504, -0.7806435044939906, 0.023908732351447283 ) );
	nodeVar90 = dot( moonDir, vec3<f32>( -0.7136270735587855, -0.38779048674065497, -0.5833994671555415 ) );
	nodeVar91 = dot( moonDir, vec3<f32>( -0.0036852019896678628, 0.004426257617826856, -0.9999834136273441 ) );
	nodeVar92 = dot( moonDir, vec3<f32>( -0.7123334032235523, 0.04668879792623504, -0.700286569055951 ) );
	nodeVar93 = max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( 0.0, smoothstep( 0.999371017297742, 0.9997299924576187, nodeVar74 ) ), smoothstep( 0.9991977111268694, 0.9996555904982065, nodeVar75 ) ), smoothstep( 0.9999267787600765, 0.9999685694985437, nodeVar76 ) ), smoothstep( 0.9998606983429603, 0.9999402038471096, nodeVar77 ) ), smoothstep( 0.9991119757146093, 0.9996187825768246, nodeVar67 ) ), smoothstep( 0.9994288172632743, 0.9997548059775028, nodeVar69 ) ), smoothstep( 0.9996969401046126, 0.9998699075191004, nodeVar78 ) ), smoothstep( 0.9979358637493063, 0.9991137936150368, nodeVar79 ) ), smoothstep( 0.9989274570508753, 0.9995395629990861, nodeVar80 ) ), smoothstep( 0.9991809120154418, 0.9996483783521418, nodeVar81 ) ), smoothstep( 0.9985062400097447, 0.9993587110494748, nodeVar82 ) ), smoothstep( 0.9991467918300935, 0.9996337299015972, nodeVar83 ) ), smoothstep( 0.9953576911007861, 0.9980064038102265, nodeVar84 ) ), smoothstep( 0.9951956564995128, 0.9979367877059345, nodeVar85 ) ), smoothstep( 0.9984833532582245, 0.9993488840761713, nodeVar86 ) ), smoothstep( 0.9970537563626833, 0.9987349676025988, nodeVar87 ) ), smoothstep( 0.9970537563626833, 0.9987349676025988, nodeVar71 ) ), smoothstep( 0.9844618535055921, 0.9933203417853972, nodeVar88 ) ), smoothstep( 0.9750905198922906, 0.9892820962661991, nodeVar89 ) ), smoothstep( 0.9761889862943292, 0.9897558184142792, nodeVar90 ) ), smoothstep( 0.9999616043350374, 0.9999835185663769, nodeVar91 ) ), smoothstep( 0.9969893918283449, 0.9987073233966025, nodeVar92 ) );
	nodeVar94 = vec2<f32>( ( 1.0 - nodeVar93 ), 1.0 );
	nodeVar95 = vec2<f32>( ( 1.0 - nodeVar93 ), 1.0 );
	nodeVar96 = vec2<f32>( ( 1.0 - nodeVar93 ), 1.0 );
	nodeVar97 = vec2<f32>( 1.0, 1.0 );
	nodeVar98 = vec2<f32>( 1.0, 1.0 );
	nodeVar99 = vec2<f32>( 1.0, 1.0 );
	nodeVar100 = vec2<f32>( 1.0, 1.0 );
	nodeVar101 = mix( 1.0, 0.42, nodeVar73 );
	nodeVar102 = ( ( ( ( ( ( ( ( 0.0 + ( ( nodeVar7 * nodeVar9 ) * nodeVar94.x ) ) + ( ( nodeVar15 * nodeVar17 ) * nodeVar95.x ) ) + ( ( nodeVar23 * nodeVar25 ) * nodeVar96.x ) ) + ( ( nodeVar31 * nodeVar33 ) * nodeVar97.x ) ) + ( ( nodeVar39 * nodeVar41 ) * nodeVar98.x ) ) + ( ( nodeVar47 * nodeVar49 ) * nodeVar99.x ) ) + ( ( nodeVar55 * nodeVar57 ) * nodeVar100.x ) ) * nodeVar101 );
	nodeVar103 = max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( max( 0.0, smoothstep( 0.9997126709196628, 0.9998616573655488, nodeVar74 ) ), smoothstep( 0.999633496213472, 0.9998235352777946, nodeVar75 ) ), smoothstep( 0.9999665530820455, 0.9999838963977847, nodeVar76 ) ), smoothstep( 0.9999363676581523, 0.9999693630188665, nodeVar77 ) ), nodeVar68 ), nodeVar70 ), smoothstep( 0.9998615616123471, 0.9999333458180459, nodeVar78 ) ), smoothstep( 0.9990569478717303, 0.9995459153979683, nodeVar79 ) ), smoothstep( 0.9995100260183822, 0.999764084169113, nodeVar80 ) ), smoothstep( 0.999625821428402, 0.9998198398927349, nodeVar81 ) ), smoothstep( 0.999317573756928, 0.9996714155475274, nodeVar82 ) ), smoothstep( 0.9996102333243555, 0.9998123342541915, nodeVar83 ) ), smoothstep( 0.9978785496388247, 0.9989784063034368, nodeVar84 ) ), smoothstep( 0.9978044705201063, 0.9989427264056033, nodeVar85 ) ), smoothstep( 0.9993071164774664, 0.9996663801238591, nodeVar86 ) ), smoothstep( 0.9986538275050568, 0.999351788210833, nodeVar87 ) ), nodeVar72 ), smoothstep( 0.9928923158290388, 0.9965757857506895, nodeVar88 ) ), smoothstep( 0.9885957976541789, 0.994503837603083, nodeVar89 ) ), smoothstep( 0.9890997981657615, 0.9947469663349795, nodeVar90 ) ), smoothstep( 0.9999824612010392, 0.9999915556508412, nodeVar91 ) ), smoothstep( 0.9986244105864074, 0.9993376216299474, nodeVar92 ) );
	nodeVar104 = ( ( ( ( ( ( ( ( 0.0 + ( nodeVar6 * nodeVar9 ) ) + ( nodeVar14 * nodeVar17 ) ) + ( nodeVar22 * nodeVar25 ) ) + ( nodeVar30 * nodeVar33 ) ) + ( nodeVar38 * nodeVar41 ) ) + ( nodeVar46 * nodeVar49 ) ) + ( nodeVar54 * nodeVar57 ) ) * nodeVar101 );
	nodeVar105 = length( ( moonDir - vec3<f32>( 0.7138630516391691, -0.14160766325447866, -0.6858183529273761 ) ) );
	nodeVar106 = fbm3D_2( ( ( moonDir * vec3<f32>( 52.0 ) ) + vec3<f32>( 2.3, -4.1, 1.7 ) ) );
	nodeVar107 = ( ( nodeVar106 * 0.36 ) + 0.8 );
	nodeVar108 = ( ( ( ( nodeVar61 - 0.5 ) * 0.65 ) + ( ( nodeVar62 - 0.5 ) * 0.5 ) ) + 1.0 );
	nodeVar109 = max( ( ( ( 1.0 - smoothstep( 0.01908023483365949, 0.027397260273972605, nodeVar105 ) ) * 0.78 ) * nodeVar107 ), ( ( ( ( 1.0 - smoothstep( 0.019569471624266144, 0.11741682974559686, ( nodeVar105 * nodeVar108 ) ) ) * smoothstep( 0.009784735812133072, 0.02446183953033268, nodeVar105 ) ) * 0.84 ) * nodeVar107 ) );
	nodeVar110 = normalize( ( ( moonDir - ( vec3<f32>( 0.7138630516391691, -0.14160766325447866, -0.6858183529273761 ) * vec3<f32>( dot( moonDir, vec3<f32>( 0.7138630516391691, -0.14160766325447866, -0.6858183529273761 ) ) ) ) ) + vec3<f32>( 0.00001, 0.00001, 0.00001 ) ) );
	nodeVar111 = fbm3D_2( ( ( nodeVar110 * vec3<f32>( 2.3 ) ) + ( vec3<f32>( 0.7138630516391691, -0.14160766325447866, -0.6858183529273761 ) * vec3<f32>( 7.3 ) ) ) );
	nodeVar112 = smoothstep( 0.48, 0.66, fbm3D_2( ( ( nodeVar110 * vec3<f32>( 4.6 ) ) + ( vec3<f32>( 0.7138630516391691, -0.14160766325447866, -0.6858183529273761 ) * vec3<f32>( -9.7 ) ) ) ) );
	nodeVar113 = smoothstep( 0.34, 0.66, ( ( ( nodeVar61 * 0.32 ) + ( nodeVar62 * 0.38 ) ) + ( nodeVar106 * 0.3 ) ) );
	nodeVar114 = mix( 0.34, 1.0, nodeVar113 );
	nodeVar115 = smoothstep( 0.38, 0.62, nodeVar111 );
	nodeVar116 = mix( 0.18, 1.0, nodeVar113 );
	nodeVar117 = ( 1.0 - clamp( ( ( nodeVar105 - 0.02446183953033268 ) / max( ( ( 0.042 * mix( 9.0, 26.0, max( nodeVar115, nodeVar112 ) ) ) - 0.02446183953033268 ), 0.0001 ) ), 0.0, 1.0 ) );
	nodeVar118 = ( ( ( ( ( max( ( smoothstep( 0.4, 0.66, nodeVar111 ) * 0.55 ), ( nodeVar112 * 0.85 ) ) * nodeVar114 ) * 0.38 ) + ( ( ( smoothstep( 0.42, 0.67, fbm3D_2( ( ( nodeVar110 * vec3<f32>( 14.5 ) ) + ( vec3<f32>( 0.7138630516391691, -0.14160766325447866, -0.6858183529273761 ) * vec3<f32>( 13.1 ) ) ) ) ) * ( ( nodeVar115 * 0.65 ) + 0.35 ) ) * nodeVar116 ) * 0.62 ) ) * ( ( smoothstep( 0.022504892367906065, 0.041585127201565555, nodeVar105 ) * nodeVar117 ) * sqrt( nodeVar117 ) ) ) * 0.96 );
	nodeVar119 = ( ( nodeVar109 + nodeVar118 ) - ( nodeVar109 * nodeVar118 ) );
	nodeVar120 = ( ( 0.0 + nodeVar119 ) - ( 0.0 * nodeVar119 ) );
	nodeVar121 = length( ( moonDir - vec3<f32>( 0.9260067033879602, -0.33850385407484473, 0.1671129140941497 ) ) );
	nodeVar122 = max( ( ( ( 1.0 - smoothstep( 0.021549441694486013, 0.030942788074133767, nodeVar121 ) ) * 0.78 ) * nodeVar107 ), ( ( ( ( 1.0 - smoothstep( 0.022101991481524117, 0.14366294462990675, ( nodeVar121 * nodeVar108 ) ) ) * smoothstep( 0.011050995740762059, 0.027627489351905146, nodeVar121 ) ) * 0.82 ) * nodeVar107 ) );
	nodeVar123 = normalize( ( ( moonDir - ( vec3<f32>( 0.9260067033879602, -0.33850385407484473, 0.1671129140941497 ) * vec3<f32>( dot( moonDir, vec3<f32>( 0.9260067033879602, -0.33850385407484473, 0.1671129140941497 ) ) ) ) ) + vec3<f32>( 0.00001, 0.00001, 0.00001 ) ) );
	nodeVar124 = fbm3D_2( ( ( nodeVar123 * vec3<f32>( 2.3 ) ) + ( vec3<f32>( 0.9260067033879602, -0.33850385407484473, 0.1671129140941497 ) * vec3<f32>( 7.3 ) ) ) );
	nodeVar125 = smoothstep( 0.48, 0.66, fbm3D_2( ( ( nodeVar123 * vec3<f32>( 4.6 ) ) + ( vec3<f32>( 0.9260067033879602, -0.33850385407484473, 0.1671129140941497 ) * vec3<f32>( -9.7 ) ) ) ) );
	nodeVar126 = smoothstep( 0.38, 0.62, nodeVar124 );
	nodeVar127 = ( 1.0 - clamp( ( ( nodeVar121 - 0.027627489351905146 ) / max( ( ( 0.046 * mix( 5.5, 15.5, max( nodeVar126, nodeVar125 ) ) ) - 0.027627489351905146 ), 0.0001 ) ), 0.0, 1.0 ) );
	nodeVar128 = ( ( ( ( ( max( ( smoothstep( 0.4, 0.66, nodeVar124 ) * 0.55 ), ( nodeVar125 * 0.85 ) ) * nodeVar114 ) * 0.35 ) + ( ( ( smoothstep( 0.42, 0.67, fbm3D_2( ( ( nodeVar123 * vec3<f32>( 14.5 ) ) + ( vec3<f32>( 0.9260067033879602, -0.33850385407484473, 0.1671129140941497 ) * vec3<f32>( 13.1 ) ) ) ) ) * ( ( nodeVar126 * 0.65 ) + 0.35 ) ) * nodeVar116 ) * 0.65 ) ) * ( ( smoothstep( 0.025417290203752736, 0.046966731898238745, nodeVar121 ) * nodeVar127 ) * sqrt( nodeVar127 ) ) ) * 0.88 );
	nodeVar129 = ( ( nodeVar122 + nodeVar128 ) - ( nodeVar122 * nodeVar128 ) );
	nodeVar130 = ( ( nodeVar120 + nodeVar129 ) - ( nodeVar120 * nodeVar129 ) );
	nodeVar131 = length( ( moonDir - vec3<f32>( 0.7800040959090812, -0.6096252536885977, 0.14124680679636656 ) ) );
	nodeVar132 = max( ( ( ( 1.0 - smoothstep( 0.00650972717854265, 0.009347300564061242, nodeVar131 ) ) * 0.74 ) * nodeVar107 ), ( ( ( ( 1.0 - smoothstep( 0.006676643260043744, 0.045901922412800736, ( nodeVar131 * nodeVar108 ) ) ) * smoothstep( 0.003338321630021872, 0.00834580407505468, nodeVar131 ) ) * 0.74 ) * nodeVar107 ) );
	nodeVar133 = normalize( ( ( moonDir - ( vec3<f32>( 0.7800040959090812, -0.6096252536885977, 0.14124680679636656 ) * vec3<f32>( dot( moonDir, vec3<f32>( 0.7800040959090812, -0.6096252536885977, 0.14124680679636656 ) ) ) ) ) + vec3<f32>( 0.00001, 0.00001, 0.00001 ) ) );
	nodeVar134 = fbm3D_2( ( ( nodeVar133 * vec3<f32>( 2.3 ) ) + ( vec3<f32>( 0.7800040959090812, -0.6096252536885977, 0.14124680679636656 ) * vec3<f32>( 7.3 ) ) ) );
	nodeVar135 = smoothstep( 0.48, 0.66, fbm3D_2( ( ( nodeVar133 * vec3<f32>( 4.6 ) ) + ( vec3<f32>( 0.7800040959090812, -0.6096252536885977, 0.14124680679636656 ) * vec3<f32>( -9.7 ) ) ) ) );
	nodeVar136 = smoothstep( 0.38, 0.62, nodeVar134 );
	nodeVar137 = ( 1.0 - clamp( ( ( nodeVar131 - 0.00834580407505468 ) / max( ( ( 0.024 * mix( 4.2, 10.5, max( nodeVar136, nodeVar135 ) ) ) - 0.00834580407505468 ), 0.0001 ) ), 0.0, 1.0 ) );
	nodeVar138 = ( ( ( ( ( max( ( smoothstep( 0.4, 0.66, nodeVar134 ) * 0.55 ), ( nodeVar135 * 0.85 ) ) * nodeVar114 ) * 0.55 ) + ( ( ( smoothstep( 0.42, 0.67, fbm3D_2( ( ( nodeVar133 * vec3<f32>( 14.5 ) ) + ( vec3<f32>( 0.7800040959090812, -0.6096252536885977, 0.14124680679636656 ) * vec3<f32>( 13.1 ) ) ) ) ) * ( ( nodeVar136 * 0.65 ) + 0.35 ) ) * nodeVar116 ) * 0.45 ) ) * ( ( smoothstep( 0.007678139749050306, 0.014187866927592954, nodeVar131 ) * nodeVar137 ) * sqrt( nodeVar137 ) ) ) * 0.68 );
	nodeVar139 = ( ( nodeVar132 + nodeVar138 ) - ( nodeVar132 * nodeVar138 ) );
	nodeVar140 = ( ( nodeVar130 + nodeVar139 ) - ( nodeVar130 * nodeVar139 ) );
	nodeVar141 = length( ( moonDir - vec3<f32>( 0.6185882026477894, -0.6748340650514321, 0.40242716134865575 ) ) );
	nodeVar142 = max( ( ( ( 1.0 - smoothstep( 0.008978934039369172, 0.012892828364222403, nodeVar141 ) ) * 0.96 ) * nodeVar107 ), ( ( ( ( 1.0 - smoothstep( 0.009209163117301715, 0.03913894324853229, ( nodeVar141 * nodeVar108 ) ) ) * smoothstep( 0.004604581558650857, 0.011511453896627144, nodeVar141 ) ) * 0.9 ) * nodeVar107 ) );
	nodeVar143 = normalize( ( ( moonDir - ( vec3<f32>( 0.6185882026477894, -0.6748340650514321, 0.40242716134865575 ) * vec3<f32>( dot( moonDir, vec3<f32>( 0.6185882026477894, -0.6748340650514321, 0.40242716134865575 ) ) ) ) ) + vec3<f32>( 0.00001, 0.00001, 0.00001 ) ) );
	nodeVar144 = fbm3D_2( ( ( nodeVar143 * vec3<f32>( 2.3 ) ) + ( vec3<f32>( 0.6185882026477894, -0.6748340650514321, 0.40242716134865575 ) * vec3<f32>( 7.3 ) ) ) );
	nodeVar145 = smoothstep( 0.48, 0.66, fbm3D_2( ( ( nodeVar143 * vec3<f32>( 4.6 ) ) + ( vec3<f32>( 0.6185882026477894, -0.6748340650514321, 0.40242716134865575 ) * vec3<f32>( -9.7 ) ) ) ) );
	nodeVar146 = smoothstep( 0.38, 0.62, nodeVar144 );
	nodeVar147 = ( 1.0 - clamp( ( ( nodeVar141 - 0.011511453896627144 ) / max( ( ( 0.026 * mix( 2.8, 6.2, max( nodeVar146, nodeVar145 ) ) ) - 0.011511453896627144 ), 0.0001 ) ), 0.0, 1.0 ) );
	nodeVar148 = ( ( ( ( ( max( ( smoothstep( 0.4, 0.66, nodeVar144 ) * 0.55 ), ( nodeVar145 * 0.85 ) ) * nodeVar114 ) * 0.55 ) + ( ( ( smoothstep( 0.42, 0.67, fbm3D_2( ( ( nodeVar143 * vec3<f32>( 14.5 ) ) + ( vec3<f32>( 0.6185882026477894, -0.6748340650514321, 0.40242716134865575 ) * vec3<f32>( 13.1 ) ) ) ) ) * ( ( nodeVar146 * 0.65 ) + 0.35 ) ) * nodeVar116 ) * 0.45 ) ) * ( ( smoothstep( 0.010590537584896973, 0.019569471624266144, nodeVar141 ) * nodeVar147 ) * sqrt( nodeVar147 ) ) ) * 0.56 );
	nodeVar149 = ( ( nodeVar142 + nodeVar148 ) - ( nodeVar142 * nodeVar148 ) );
	nodeVar150 = clamp( ( ( nodeVar140 + nodeVar149 ) - ( nodeVar140 * nodeVar149 ) ), 0.0, 1.0 );
	nodeVar151 = floor( ( ( moonDir * vec3<f32>( 58.0 ) ) + vec3<f32>( 3.1, -5.7, 2.4 ) ) );
	nodeVar152 = hash33( ( nodeVar151 + vec3<f32>( 19.3, 7.1, 31.7 ) ) );
	nodeVar153 = mix( 0.055, 0.17, ( nodeVar152.y * nodeVar152.y ) );
	nodeVar154 = ( length( ( moonDir - normalize( ( ( nodeVar151 + ( ( hash33( nodeVar151 ) * vec3<f32>( 0.56 ) ) + vec3<f32>( 0.22 ) ) ) - vec3<f32>( 3.1, -5.7, 2.4 ) ) ) ) ) * 58.0 );
	nodeVar155 = floor( ( ( moonDir * vec3<f32>( 145.0 ) ) + vec3<f32>( -7.4, 4.2, -9.1 ) ) );
	nodeVar156 = hash33( ( nodeVar155 + vec3<f32>( 19.3, 7.1, 31.7 ) ) );
	nodeVar157 = mix( 0.055, 0.17, ( nodeVar156.y * nodeVar156.y ) );
	nodeVar158 = ( length( ( moonDir - normalize( ( ( nodeVar155 + ( ( hash33( nodeVar155 ) * vec3<f32>( 0.56 ) ) + vec3<f32>( 0.22 ) ) ) - vec3<f32>( -7.4, 4.2, -9.1 ) ) ) ) ) * 145.0 );
	nodeVar159 = ( clamp( ( ( ( mix( ( ( ( ( ( 0.047 + ( ( nodeVar60 - 0.5 ) * 0.02 ) ) + ( ( nodeVar61 - 0.5 ) * 0.016 ) ) + ( ( nodeVar62 - 0.5 ) * 0.014 ) ) + ( nodeVar63 * 0.014 ) ) + ( ( ridgedFbm3D_3( ( moonDir * vec3<f32>( 7.5 ) ) ) - 0.5 ) * 0.012 ) ), ( ( ( ( 0.0175 + ( ( nodeVar60 - 0.5 ) * 0.011 ) ) + ( ( nodeVar61 - 0.5 ) * 0.009 ) ) + ( ( nodeVar62 - 0.5 ) * 0.007 ) ) + ( nodeVar63 * 0.007 ) ), nodeVar73 ) * ( ( ( ( ( 1.0 + ( max( nodeVar102, 0.0 ) * 0.45 ) ) + ( nodeVar102 * 0.24 ) ) + ( ( ( nodeVar93 - nodeVar103 ) * clamp( ( ( nodeVar104 * 2.2 ) + 0.6 ), 0.1, 1.0 ) ) * 0.26 ) ) - ( nodeVar103 * 0.06 ) ) + ( nodeVar104 * 0.32 ) ) ) + ( nodeVar150 * 0.036 ) ) + ( clamp( ( ( ( ( step( 0.8, nodeVar152.x ) * max( ( 1.0 - smoothstep( ( nodeVar153 * 0.22 ), nodeVar153, nodeVar154 ) ), ( ( 1.0 - smoothstep( ( nodeVar153 * 0.45 ), ( nodeVar153 * 2.1 ), nodeVar154 ) ) * 0.32 ) ) ) * ( ( nodeVar152.z * 0.65 ) + 0.35 ) ) * 0.85 ) + ( ( ( step( 0.74, nodeVar156.x ) * max( ( 1.0 - smoothstep( ( nodeVar157 * 0.22 ), nodeVar157, nodeVar158 ) ), ( ( 1.0 - smoothstep( ( nodeVar157 * 0.45 ), ( nodeVar157 * 2.1 ), nodeVar158 ) ) * 0.32 ) ) ) * ( ( nodeVar156.z * 0.65 ) + 0.35 ) ) * 0.75 ) ), 0.0, 1.0 ) * mix( 0.026, 0.016, nodeVar73 ) ) ), 0.011, 0.105 ) / 0.038891 );
	nodeVar160 = cross( nodeVar2, moonDir );
	nodeVar161 = dot( nodeVar1, nodeVar160 );
	nodeVar162 = ( ( ( ( nodeVar160 * vec3<f32>( ( ( ( ( ( ( ( 0.0 + ( dot( nodeVar10, nodeVar94 ) * nodeVar9 ) ) + ( dot( nodeVar18, nodeVar95 ) * nodeVar17 ) ) + ( dot( nodeVar26, nodeVar96 ) * nodeVar25 ) ) + ( dot( nodeVar34, nodeVar97 ) * nodeVar33 ) ) + ( dot( nodeVar42, nodeVar98 ) * nodeVar41 ) ) + ( dot( nodeVar50, nodeVar99 ) * nodeVar49 ) ) + ( dot( nodeVar58, nodeVar100 ) * nodeVar57 ) ) ) ) + ( cross( moonDir, nodeVar1 ) * vec3<f32>( ( ( ( ( ( ( ( 0.0 + ( dot( nodeVar11, nodeVar94 ) * nodeVar9 ) ) + ( dot( nodeVar19, nodeVar95 ) * nodeVar17 ) ) + ( dot( nodeVar27, nodeVar96 ) * nodeVar25 ) ) + ( dot( nodeVar35, nodeVar97 ) * nodeVar33 ) ) + ( dot( nodeVar43, nodeVar98 ) * nodeVar41 ) ) + ( dot( nodeVar51, nodeVar99 ) * nodeVar49 ) ) + ( dot( nodeVar59, nodeVar100 ) * nodeVar57 ) ) ) ) ) * vec3<f32>( ( sign( nodeVar161 ) / max( abs( nodeVar161 ), 1e-10 ) ) ) ) * vec3<f32>( nodeVar101 ) );
	nodeVar163 = normalize( ( object.nodeUniform0 * normalize( ( moonGeomNormal - ( nodeVar162 / vec3<f32>( max( 1.0, ( length( nodeVar162 ) * 1.2 ) ) ) ) ) ) ) );
	nodeVar164 = normalize( ( render.cameraPosition - v_positionWorld ) );
	nodeVar165 = normalize( ( nodeVar163 + ( nodeVar164 * vec3<f32>( max( ( 0.045 - dot( nodeVar163, nodeVar164 ) ), 0.0 ) ) ) ) );
	nodeVar166 = dot( nodeVar165, object.nodeUniform3 );
	nodeVar167 = clamp( nodeVar166, 0.000001, 1.0 );
	nodeVar168 = sqrt( max( ( 1.0 - ( nodeVar167 * nodeVar167 ) ), 0.0 ) );
	nodeVar169 = max( ( nodeVar168 / nodeVar167 ), 0.000001 );
	nodeVar170 = exp( ( -1.6587108397870376 / ( nodeVar169 * nodeVar169 ) ) );
	nodeVar171 = clamp( dot( object.nodeUniform3, nodeVar164 ), -1.0, 1.0 );
	nodeVar172 = dot( nodeVar165, nodeVar164 );
	nodeVar173 = clamp( nodeVar172, 0.000001, 1.0 );
	nodeVar174 = sqrt( max( ( 1.0 - ( nodeVar173 * nodeVar173 ) ), 0.0 ) );
	nodeVar175 = ( nodeVar168 * nodeVar174 );
	nodeVar176 = mix( 1.0, clamp( ( ( nodeVar171 - ( nodeVar167 * nodeVar173 ) ) / max( nodeVar175, 0.000001 ) ), -1.0, 1.0 ), step( 0.000001, nodeVar175 ) );
	nodeVar177 = acos( nodeVar176 );
	nodeVar178 = sin( ( nodeVar177 / 2.0 ) );
	nodeVar179 = ( nodeVar178 * nodeVar178 );
	nodeVar180 = max( ( nodeVar174 / nodeVar173 ), 0.000001 );
	nodeVar181 = exp( ( -1.6587108397870376 / ( nodeVar180 * nodeVar180 ) ) );
	nodeVar182 = exp( ( -1.4532502312051174 / nodeVar169 ) );
	nodeVar183 = ( nodeVar177 / 3.141592653589793 );
	nodeVar184 = exp( ( -1.4532502312051174 / nodeVar180 ) );
	nodeVar185 = ( ( 2.0 - nodeVar182 ) - ( nodeVar183 * nodeVar184 ) );
	nodeVar186 = ( ( 2.0 - nodeVar184 ) - ( nodeVar183 * nodeVar182 ) );
	nodeVar187 = step( nodeVar173, nodeVar167 );
	nodeVar188 = mix( ( ( nodeVar167 + ( ( nodeVar168 * 0.4380661765590501 ) * ( ( nodeVar170 - ( nodeVar179 * nodeVar181 ) ) / nodeVar185 ) ) ) * 0.7898593950984064 ), ( ( nodeVar167 + ( ( nodeVar168 * 0.4380661765590501 ) * ( ( ( nodeVar176 * nodeVar181 ) + ( nodeVar179 * nodeVar170 ) ) / nodeVar186 ) ) ) * 0.7898593950984064 ), nodeVar187 );
	nodeVar189 = ( ( nodeVar173 + ( ( nodeVar174 * 0.4380661765590501 ) * ( ( ( nodeVar176 * nodeVar170 ) + ( nodeVar179 * nodeVar181 ) ) / nodeVar185 ) ) ) * 0.7898593950984064 );
	nodeVar190 = ( ( nodeVar173 + ( ( nodeVar174 * 0.4380661765590501 ) * ( ( nodeVar181 - ( nodeVar179 * nodeVar170 ) ) / nodeVar186 ) ) ) * 0.7898593950984064 );
	nodeVar191 = mix( nodeVar189, nodeVar190, nodeVar187 );
	nodeVar192 = ( 0.233157 * 0.233157 );
	nodeVar193 = ( 1.0 - nodeVar192 );
	nodeVar194 = max( nodeVar188, 0.000001 );
	nodeVar195 = sqrt( ( 1.0 - 0.33778 ) );
	nodeVar196 = ( ( 1.0 - nodeVar195 ) / ( 1.0 + nodeVar195 ) );
	nodeVar197 = max( nodeVar191, 0.000001 );
	nodeVar198 = sqrt( ( 1.0 - 0.33778 ) );
	nodeVar199 = ( ( 1.0 - nodeVar198 ) / ( 1.0 + nodeVar198 ) );
	nodeVar200 = ( ( nodeVar173 + ( ( nodeVar174 * 0.4380661765590501 ) * ( nodeVar181 / ( 2.0 - nodeVar184 ) ) ) ) * 0.7898593950984064 );
	nodeVar201 = ( ( nodeVar167 + ( ( nodeVar168 * 0.4380661765590501 ) * ( nodeVar170 / ( 2.0 - nodeVar182 ) ) ) ) * 0.7898593950984064 );
	nodeVar202 = exp( ( tan( ( min( nodeVar177, 3.141591653589793 ) / 2.0 ) ) * -2.0 ) );
	nodeVar203 = normalize( v_positionWorld );
	nodeVar204 = clamp( ( - nodeVar102 ), 0.0, 0.48 );
	nodeVar205 = dot( nodeVar203, object.nodeUniform3 );
	nodeVar206 = clamp( nodeVar172, 0.000001, 1.0 );
	nodeVar207 = sqrt( max( ( 1.0 - ( nodeVar206 * nodeVar206 ) ), 0.0 ) );
	nodeVar208 = max( ( nodeVar207 / nodeVar206 ), 0.000001 );
	nodeVar209 = exp( ( -1.6587108397870376 / ( nodeVar208 * nodeVar208 ) ) );
	nodeVar210 = clamp( 1.0, -1.0, 1.0 );
	nodeVar211 = clamp( nodeVar172, 0.000001, 1.0 );
	nodeVar212 = sqrt( max( ( 1.0 - ( nodeVar211 * nodeVar211 ) ), 0.0 ) );
	nodeVar213 = ( nodeVar207 * nodeVar212 );
	nodeVar214 = mix( 1.0, clamp( ( ( nodeVar210 - ( nodeVar206 * nodeVar211 ) ) / max( nodeVar213, 0.000001 ) ), -1.0, 1.0 ), step( 0.000001, nodeVar213 ) );
	nodeVar215 = acos( nodeVar214 );
	nodeVar216 = sin( ( nodeVar215 / 2.0 ) );
	nodeVar217 = ( nodeVar216 * nodeVar216 );
	nodeVar218 = max( ( nodeVar212 / nodeVar211 ), 0.000001 );
	nodeVar219 = exp( ( -1.6587108397870376 / ( nodeVar218 * nodeVar218 ) ) );
	nodeVar220 = exp( ( -1.4532502312051174 / nodeVar208 ) );
	nodeVar221 = ( nodeVar215 / 3.141592653589793 );
	nodeVar222 = exp( ( -1.4532502312051174 / nodeVar218 ) );
	nodeVar223 = ( ( 2.0 - nodeVar220 ) - ( nodeVar221 * nodeVar222 ) );
	nodeVar224 = ( ( 2.0 - nodeVar222 ) - ( nodeVar221 * nodeVar220 ) );
	nodeVar225 = step( nodeVar211, nodeVar206 );
	nodeVar226 = mix( ( ( nodeVar206 + ( ( nodeVar207 * 0.4380661765590501 ) * ( ( nodeVar209 - ( nodeVar217 * nodeVar219 ) ) / nodeVar223 ) ) ) * 0.7898593950984064 ), ( ( nodeVar206 + ( ( nodeVar207 * 0.4380661765590501 ) * ( ( ( nodeVar214 * nodeVar219 ) + ( nodeVar217 * nodeVar209 ) ) / nodeVar224 ) ) ) * 0.7898593950984064 ), nodeVar225 );
	nodeVar227 = ( ( nodeVar211 + ( ( nodeVar212 * 0.4380661765590501 ) * ( ( ( nodeVar214 * nodeVar209 ) + ( nodeVar217 * nodeVar219 ) ) / nodeVar223 ) ) ) * 0.7898593950984064 );
	nodeVar228 = ( ( nodeVar211 + ( ( nodeVar212 * 0.4380661765590501 ) * ( ( nodeVar219 - ( nodeVar217 * nodeVar209 ) ) / nodeVar224 ) ) ) * 0.7898593950984064 );
	nodeVar229 = mix( nodeVar227, nodeVar228, nodeVar225 );
	nodeVar230 = ( 0.233157 * 0.233157 );
	nodeVar231 = ( 1.0 - nodeVar230 );
	nodeVar232 = max( nodeVar226, 0.000001 );
	nodeVar233 = sqrt( ( 1.0 - 0.33778 ) );
	nodeVar234 = ( ( 1.0 - nodeVar233 ) / ( 1.0 + nodeVar233 ) );
	nodeVar235 = max( nodeVar229, 0.000001 );
	nodeVar236 = sqrt( ( 1.0 - 0.33778 ) );
	nodeVar237 = ( ( 1.0 - nodeVar236 ) / ( 1.0 + nodeVar236 ) );
	nodeVar238 = ( ( nodeVar211 + ( ( nodeVar212 * 0.4380661765590501 ) * ( nodeVar219 / ( 2.0 - nodeVar222 ) ) ) ) * 0.7898593950984064 );
	nodeVar239 = ( ( nodeVar206 + ( ( nodeVar207 * 0.4380661765590501 ) * ( nodeVar209 / ( 2.0 - nodeVar220 ) ) ) ) * 0.7898593950984064 );
	nodeVar240 = exp( ( tan( ( min( nodeVar215, 3.141591653589793 ) / 2.0 ) ) * -2.0 ) );
	nodeVar241 = ( mix( ( ( ( ( ( nodeVar159 * ( ( ( ( 0.33778 / 4.0 ) * ( nodeVar188 / ( nodeVar188 + nodeVar191 ) ) ) * ( ( ( ( ( ( 1.0 + 0.369601 ) / 2.0 ) * ( nodeVar193 / pow( ( ( 1.0 - ( ( 0.233157 * 2.0 ) * nodeVar171 ) ) + nodeVar192 ), 1.5 ) ) ) + ( ( ( 1.0 - 0.369601 ) / 2.0 ) * ( nodeVar193 / pow( ( ( 1.0 + ( ( 0.233157 * 2.0 ) * nodeVar171 ) ) + nodeVar192 ), 1.5 ) ) ) ) * ( 1.0 + ( 1.715581 / ( 1.0 + ( ( sqrt( max( ( 1.0 - ( nodeVar171 * nodeVar171 ) ), 0.0 ) ) / max( ( 1.0 + nodeVar171 ), 0.000001 ) ) / max( 0.059936, 0.000001 ) ) ) ) ) ) + ( ( ( 1.0 / ( 1.0 - ( ( 0.33778 * nodeVar194 ) * ( nodeVar196 + ( ( ( 1.0 - ( ( nodeVar196 * 2.0 ) * nodeVar194 ) ) / 2.0 ) * log( ( ( 1.0 + nodeVar194 ) / nodeVar194 ) ) ) ) ) ) ) * ( 1.0 / ( 1.0 - ( ( 0.33778 * nodeVar197 ) * ( nodeVar199 + ( ( ( 1.0 - ( ( nodeVar199 * 2.0 ) * nodeVar197 ) ) / 2.0 ) * log( ( ( 1.0 + nodeVar197 ) / nodeVar197 ) ) ) ) ) ) ) ) - 1.0 ) ) ) * mix( ( ( ( nodeVar189 / nodeVar200 ) * ( nodeVar167 / nodeVar201 ) ) * ( 0.7898593950984064 / ( ( 1.0 - nodeVar202 ) + ( ( nodeVar202 * 0.7898593950984064 ) * ( nodeVar173 / nodeVar200 ) ) ) ) ), ( ( ( nodeVar190 / nodeVar200 ) * ( nodeVar167 / nodeVar201 ) ) * ( 0.7898593950984064 / ( ( 1.0 - nodeVar202 ) + ( ( nodeVar202 * 0.7898593950984064 ) * ( nodeVar167 / nodeVar201 ) ) ) ) ), nodeVar187 ) ) ) * step( 0.000001, nodeVar166 ) ) * step( 0.000001, nodeVar172 ) ) * smoothstep( -0.04, 0.03, dot( nodeVar203, object.nodeUniform3 ) ) ) * ( 1.0 - ( smoothstep( 0.0, 0.09, nodeVar204 ) * smoothstep( -0.035, 0.035, ( ( ( nodeVar204 * 0.56 ) + ( ( nodeVar205 - nodeVar166 ) * 0.4 ) ) - nodeVar205 ) ) ) ) ), ( ( ( nodeVar159 * ( ( ( ( 0.33778 / 4.0 ) * ( nodeVar226 / ( nodeVar226 + nodeVar229 ) ) ) * ( ( ( ( ( ( 1.0 + 0.369601 ) / 2.0 ) * ( nodeVar231 / pow( ( ( 1.0 - ( ( 0.233157 * 2.0 ) * nodeVar210 ) ) + nodeVar230 ), 1.5 ) ) ) + ( ( ( 1.0 - 0.369601 ) / 2.0 ) * ( nodeVar231 / pow( ( ( 1.0 + ( ( 0.233157 * 2.0 ) * nodeVar210 ) ) + nodeVar230 ), 1.5 ) ) ) ) * ( 1.0 + ( 1.715581 / ( 1.0 + ( ( sqrt( max( ( 1.0 - ( nodeVar210 * nodeVar210 ) ), 0.0 ) ) / max( ( 1.0 + nodeVar210 ), 0.000001 ) ) / max( 0.059936, 0.000001 ) ) ) ) ) ) + ( ( ( 1.0 / ( 1.0 - ( ( 0.33778 * nodeVar232 ) * ( nodeVar234 + ( ( ( 1.0 - ( ( nodeVar234 * 2.0 ) * nodeVar232 ) ) / 2.0 ) * log( ( ( 1.0 + nodeVar232 ) / nodeVar232 ) ) ) ) ) ) ) * ( 1.0 / ( 1.0 - ( ( 0.33778 * nodeVar235 ) * ( nodeVar237 + ( ( ( 1.0 - ( ( nodeVar237 * 2.0 ) * nodeVar235 ) ) / 2.0 ) * log( ( ( 1.0 + nodeVar235 ) / nodeVar235 ) ) ) ) ) ) ) ) - 1.0 ) ) ) * mix( ( ( ( nodeVar227 / nodeVar238 ) * ( nodeVar206 / nodeVar239 ) ) * ( 0.7898593950984064 / ( ( 1.0 - nodeVar240 ) + ( ( nodeVar240 * 0.7898593950984064 ) * ( nodeVar211 / nodeVar238 ) ) ) ) ), ( ( ( nodeVar228 / nodeVar238 ) * ( nodeVar206 / nodeVar239 ) ) * ( 0.7898593950984064 / ( ( 1.0 - nodeVar240 ) + ( ( nodeVar240 * 0.7898593950984064 ) * ( nodeVar206 / nodeVar239 ) ) ) ) ), nodeVar225 ) ) ) * step( 0.000001, nodeVar172 ) ) * step( 0.000001, nodeVar172 ) ), object.nodeUniform4 ) * object.nodeUniform5 );
	nodeVar242 = dot( nodeVar165, object.nodeUniform7 );
	nodeVar243 = clamp( nodeVar242, 0.000001, 1.0 );
	nodeVar244 = sqrt( max( ( 1.0 - ( nodeVar243 * nodeVar243 ) ), 0.0 ) );
	nodeVar245 = max( ( nodeVar244 / nodeVar243 ), 0.000001 );
	nodeVar246 = exp( ( -1.6587108397870376 / ( nodeVar245 * nodeVar245 ) ) );
	nodeVar247 = clamp( dot( object.nodeUniform7, nodeVar164 ), -1.0, 1.0 );
	nodeVar248 = clamp( nodeVar172, 0.000001, 1.0 );
	nodeVar249 = sqrt( max( ( 1.0 - ( nodeVar248 * nodeVar248 ) ), 0.0 ) );
	nodeVar250 = ( nodeVar244 * nodeVar249 );
	nodeVar251 = mix( 1.0, clamp( ( ( nodeVar247 - ( nodeVar243 * nodeVar248 ) ) / max( nodeVar250, 0.000001 ) ), -1.0, 1.0 ), step( 0.000001, nodeVar250 ) );
	nodeVar252 = acos( nodeVar251 );
	nodeVar253 = sin( ( nodeVar252 / 2.0 ) );
	nodeVar254 = ( nodeVar253 * nodeVar253 );
	nodeVar255 = max( ( nodeVar249 / nodeVar248 ), 0.000001 );
	nodeVar256 = exp( ( -1.6587108397870376 / ( nodeVar255 * nodeVar255 ) ) );
	nodeVar257 = exp( ( -1.4532502312051174 / nodeVar245 ) );
	nodeVar258 = ( nodeVar252 / 3.141592653589793 );
	nodeVar259 = exp( ( -1.4532502312051174 / nodeVar255 ) );
	nodeVar260 = ( ( 2.0 - nodeVar257 ) - ( nodeVar258 * nodeVar259 ) );
	nodeVar261 = ( ( 2.0 - nodeVar259 ) - ( nodeVar258 * nodeVar257 ) );
	nodeVar262 = step( nodeVar248, nodeVar243 );
	nodeVar263 = mix( ( ( nodeVar243 + ( ( nodeVar244 * 0.4380661765590501 ) * ( ( nodeVar246 - ( nodeVar254 * nodeVar256 ) ) / nodeVar260 ) ) ) * 0.7898593950984064 ), ( ( nodeVar243 + ( ( nodeVar244 * 0.4380661765590501 ) * ( ( ( nodeVar251 * nodeVar256 ) + ( nodeVar254 * nodeVar246 ) ) / nodeVar261 ) ) ) * 0.7898593950984064 ), nodeVar262 );
	nodeVar264 = ( ( nodeVar248 + ( ( nodeVar249 * 0.4380661765590501 ) * ( ( ( nodeVar251 * nodeVar246 ) + ( nodeVar254 * nodeVar256 ) ) / nodeVar260 ) ) ) * 0.7898593950984064 );
	nodeVar265 = ( ( nodeVar248 + ( ( nodeVar249 * 0.4380661765590501 ) * ( ( nodeVar256 - ( nodeVar254 * nodeVar246 ) ) / nodeVar261 ) ) ) * 0.7898593950984064 );
	nodeVar266 = mix( nodeVar264, nodeVar265, nodeVar262 );
	nodeVar267 = ( 0.233157 * 0.233157 );
	nodeVar268 = ( 1.0 - nodeVar267 );
	nodeVar269 = max( nodeVar263, 0.000001 );
	nodeVar270 = sqrt( ( 1.0 - 0.33778 ) );
	nodeVar271 = ( ( 1.0 - nodeVar270 ) / ( 1.0 + nodeVar270 ) );
	nodeVar272 = max( nodeVar266, 0.000001 );
	nodeVar273 = sqrt( ( 1.0 - 0.33778 ) );
	nodeVar274 = ( ( 1.0 - nodeVar273 ) / ( 1.0 + nodeVar273 ) );
	nodeVar275 = ( ( nodeVar248 + ( ( nodeVar249 * 0.4380661765590501 ) * ( nodeVar256 / ( 2.0 - nodeVar259 ) ) ) ) * 0.7898593950984064 );
	nodeVar276 = ( ( nodeVar243 + ( ( nodeVar244 * 0.4380661765590501 ) * ( nodeVar246 / ( 2.0 - nodeVar257 ) ) ) ) * 0.7898593950984064 );
	nodeVar277 = exp( ( tan( ( min( nodeVar252, 3.141591653589793 ) / 2.0 ) ) * -2.0 ) );
	DiffuseColor = vec4<f32>( ( ( vec3<f32>( nodeVar241 ) + ( ( ( object.nodeUniform6 * vec3<f32>( ( ( ( nodeVar159 * ( ( ( ( 0.33778 / 4.0 ) * ( nodeVar263 / ( nodeVar263 + nodeVar266 ) ) ) * ( ( ( ( ( ( 1.0 + 0.369601 ) / 2.0 ) * ( nodeVar268 / pow( ( ( 1.0 - ( ( 0.233157 * 2.0 ) * nodeVar247 ) ) + nodeVar267 ), 1.5 ) ) ) + ( ( ( 1.0 - 0.369601 ) / 2.0 ) * ( nodeVar268 / pow( ( ( 1.0 + ( ( 0.233157 * 2.0 ) * nodeVar247 ) ) + nodeVar267 ), 1.5 ) ) ) ) * ( 1.0 + ( 1.715581 / ( 1.0 + ( ( sqrt( max( ( 1.0 - ( nodeVar247 * nodeVar247 ) ), 0.0 ) ) / max( ( 1.0 + nodeVar247 ), 0.000001 ) ) / max( 0.059936, 0.000001 ) ) ) ) ) ) + ( ( ( 1.0 / ( 1.0 - ( ( 0.33778 * nodeVar269 ) * ( nodeVar271 + ( ( ( 1.0 - ( ( nodeVar271 * 2.0 ) * nodeVar269 ) ) / 2.0 ) * log( ( ( 1.0 + nodeVar269 ) / nodeVar269 ) ) ) ) ) ) ) * ( 1.0 / ( 1.0 - ( ( 0.33778 * nodeVar272 ) * ( nodeVar274 + ( ( ( 1.0 - ( ( nodeVar274 * 2.0 ) * nodeVar272 ) ) / 2.0 ) * log( ( ( 1.0 + nodeVar272 ) / nodeVar272 ) ) ) ) ) ) ) ) - 1.0 ) ) ) * mix( ( ( ( nodeVar264 / nodeVar275 ) * ( nodeVar243 / nodeVar276 ) ) * ( 0.7898593950984064 / ( ( 1.0 - nodeVar277 ) + ( ( nodeVar277 * 0.7898593950984064 ) * ( nodeVar248 / nodeVar275 ) ) ) ) ), ( ( ( nodeVar265 / nodeVar275 ) * ( nodeVar243 / nodeVar276 ) ) * ( 0.7898593950984064 / ( ( 1.0 - nodeVar277 ) + ( ( nodeVar277 * 0.7898593950984064 ) * ( nodeVar243 / nodeVar276 ) ) ) ) ), nodeVar262 ) ) ) * step( 0.000001, nodeVar242 ) ) * step( 0.000001, nodeVar172 ) ) ) ) * vec3<f32>( object.nodeUniform5 ) ) * vec3<f32>( mix( 1.0, object.nodeUniform8, ( 1.0 - smoothstep( 0.0, 0.05, nodeVar241 ) ) ) ) ) ) * mix( mix( vec3<f32>( 1.03, 1.0, 0.94 ), mix( vec3<f32>( 0.86, 0.9, 0.98 ), vec3<f32>( 0.98, 0.93, 0.87 ), smoothstep( 0.35, 0.68, nodeVar60 ) ), nodeVar73 ), vec3<f32>( 1.05, 1.04, 1.02 ), ( nodeVar150 * 0.7 ) ) ), 1.0 );
	DiffuseColor.w = ( DiffuseColor.w * object.nodeUniform9 );
	DiffuseColor.w = 1.0;
	nodeVar278 = max( vec4<f32>( DiffuseColor.xyz, DiffuseColor.w ), vec4<f32>( 0.0 ) );
	Output = nodeVar278;

	// result

	output.color = nodeVar278;

	return output;

}

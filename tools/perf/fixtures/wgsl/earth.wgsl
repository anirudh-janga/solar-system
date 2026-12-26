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
	nodeUniform0 : mat4x4<f32>,
	nodeUniform1 : vec3<f32>,
	nodeUniform3 : vec3<f32>,
	nodeUniform4 : f32,
	nodeUniform5 : f32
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
var<private> earthDir : vec3<f32>;
var<private> earthNormal : vec3<f32>;
var<private> earthView : vec3<f32>;
var<private> earthNdl : f32;
var<private> earthWarp : vec3<f32>;
var<private> earthCont : f32;
var<private> earthMtn : f32;
var<private> earthLat : f32;
var<private> earthLand : f32;
var<private> nodeVar0 : f32;
var<private> earthIce : f32;
var<private> earthCloud : f32;
var<private> earthCloudMask : f32;
var<private> nodeVar1 : f32;
var<private> nodeVar2 : vec3<f32>;
var<private> nodeVar3 : vec3<f32>;
var<private> Output : vec4<f32>;
var<private> nodeVar4 : vec4<f32>;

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

fn fbm3D_3 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;

	nodeVar0 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );

	return ( ( ( ( 0.0 + ( gradNoise3D( pIn ) * 0.5 ) ) + ( gradNoise3D( nodeVar0 ) * 0.25 ) ) + ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar0.y * 0.8 ) + ( nodeVar0.z * 0.6 ) ), ( ( ( nodeVar0.x * -0.8 ) + ( nodeVar0.y * 0.36 ) ) - ( nodeVar0.z * 0.48 ) ), ( ( ( nodeVar0.x * -0.6 ) - ( nodeVar0.y * 0.48 ) ) + ( nodeVar0.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) ) ) * 0.125 ) ) / 0.875 );

}

fn fbm3D_5 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;
	var nodeVar2 : vec3<f32>;

	nodeVar0 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );
	nodeVar1 = ( ( vec3<f32>( ( ( nodeVar0.y * 0.8 ) + ( nodeVar0.z * 0.6 ) ), ( ( ( nodeVar0.x * -0.8 ) + ( nodeVar0.y * 0.36 ) ) - ( nodeVar0.z * 0.48 ) ), ( ( ( nodeVar0.x * -0.6 ) - ( nodeVar0.y * 0.48 ) ) + ( nodeVar0.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );
	nodeVar2 = ( ( vec3<f32>( ( ( nodeVar1.y * 0.8 ) + ( nodeVar1.z * 0.6 ) ), ( ( ( nodeVar1.x * -0.8 ) + ( nodeVar1.y * 0.36 ) ) - ( nodeVar1.z * 0.48 ) ), ( ( ( nodeVar1.x * -0.6 ) - ( nodeVar1.y * 0.48 ) ) + ( nodeVar1.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );

	return ( ( ( ( ( ( 0.0 + ( gradNoise3D( pIn ) * 0.5 ) ) + ( gradNoise3D( nodeVar0 ) * 0.25 ) ) + ( gradNoise3D( nodeVar1 ) * 0.125 ) ) + ( gradNoise3D( nodeVar2 ) * 0.0625 ) ) + ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar2.y * 0.8 ) + ( nodeVar2.z * 0.6 ) ), ( ( ( nodeVar2.x * -0.8 ) + ( nodeVar2.y * 0.36 ) ) - ( nodeVar2.z * 0.48 ) ), ( ( ( nodeVar2.x * -0.6 ) - ( nodeVar2.y * 0.48 ) ) + ( nodeVar2.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) ) ) * 0.03125 ) ) / 0.96875 );

}

fn ridgedFbm3D_4 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : f32;
	var nodeVar1 : f32;
	var nodeVar2 : vec3<f32>;
	var nodeVar3 : f32;
	var nodeVar4 : f32;
	var nodeVar5 : vec3<f32>;
	var nodeVar6 : f32;
	var nodeVar7 : f32;
	var nodeVar8 : f32;
	var nodeVar9 : f32;

	nodeVar0 = ( ( gradNoise3D( pIn ) * 2.0 ) - 1.0 );
	nodeVar1 = clamp( ( ( 1.025 - sqrt( ( ( nodeVar0 * nodeVar0 ) + 0.06 ) ) ) / 0.78 ), 0.0, 1.0 );
	nodeVar2 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.07 ) ) + vec3<f32>( 13.1, -7.4, 21.8 ) );
	nodeVar3 = ( ( gradNoise3D( nodeVar2 ) * 2.0 ) - 1.0 );
	nodeVar4 = clamp( ( ( 1.025 - sqrt( ( ( nodeVar3 * nodeVar3 ) + 0.06 ) ) ) / 0.78 ), 0.0, 1.0 );
	nodeVar5 = ( ( vec3<f32>( ( ( nodeVar2.y * 0.8 ) + ( nodeVar2.z * 0.6 ) ), ( ( ( nodeVar2.x * -0.8 ) + ( nodeVar2.y * 0.36 ) ) - ( nodeVar2.z * 0.48 ) ), ( ( ( nodeVar2.x * -0.6 ) - ( nodeVar2.y * 0.48 ) ) + ( nodeVar2.z * 0.64 ) ) ) * vec3<f32>( 2.07 ) ) + vec3<f32>( 13.1, -7.4, 21.8 ) );
	nodeVar6 = ( ( gradNoise3D( nodeVar5 ) * 2.0 ) - 1.0 );
	nodeVar7 = clamp( ( ( 1.025 - sqrt( ( ( nodeVar6 * nodeVar6 ) + 0.06 ) ) ) / 0.78 ), 0.0, 1.0 );
	nodeVar8 = ( ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar5.y * 0.8 ) + ( nodeVar5.z * 0.6 ) ), ( ( ( nodeVar5.x * -0.8 ) + ( nodeVar5.y * 0.36 ) ) - ( nodeVar5.z * 0.48 ) ), ( ( ( nodeVar5.x * -0.6 ) - ( nodeVar5.y * 0.48 ) ) + ( nodeVar5.z * 0.64 ) ) ) * vec3<f32>( 2.07 ) ) + vec3<f32>( 13.1, -7.4, 21.8 ) ) ) * 2.0 ) - 1.0 );
	nodeVar9 = clamp( ( ( 1.025 - sqrt( ( ( nodeVar8 * nodeVar8 ) + 0.06 ) ) ) / 0.78 ), 0.0, 1.0 );

	return ( ( ( ( ( 0.0 + ( ( nodeVar1 * nodeVar1 ) * 0.5 ) ) + ( ( nodeVar4 * nodeVar4 ) * 0.25 ) ) + ( ( nodeVar7 * nodeVar7 ) * 0.125 ) ) + ( ( nodeVar9 * nodeVar9 ) * 0.0625 ) ) / 0.9375 );

}

fn fbm3D_4 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;

	nodeVar0 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );
	nodeVar1 = ( ( vec3<f32>( ( ( nodeVar0.y * 0.8 ) + ( nodeVar0.z * 0.6 ) ), ( ( ( nodeVar0.x * -0.8 ) + ( nodeVar0.y * 0.36 ) ) - ( nodeVar0.z * 0.48 ) ), ( ( ( nodeVar0.x * -0.6 ) - ( nodeVar0.y * 0.48 ) ) + ( nodeVar0.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );

	return ( ( ( ( ( 0.0 + ( gradNoise3D( pIn ) * 0.5 ) ) + ( gradNoise3D( nodeVar0 ) * 0.25 ) ) + ( gradNoise3D( nodeVar1 ) * 0.125 ) ) + ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar1.y * 0.8 ) + ( nodeVar1.z * 0.6 ) ), ( ( ( nodeVar1.x * -0.8 ) + ( nodeVar1.y * 0.36 ) ) - ( nodeVar1.z * 0.48 ) ), ( ( ( nodeVar1.x * -0.6 ) - ( nodeVar1.y * 0.48 ) ) + ( nodeVar1.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) ) ) * 0.0625 ) ) / 0.9375 );

}



@fragment
fn main( @location( 0 ) positionLocal : vec3<f32>,
	@location( 1 ) v_positionWorld : vec3<f32> ) -> OutputStruct {

	// flow
	// code

	earthDir = normalize( positionLocal );
	earthNormal = normalize( ( v_positionWorld - object.nodeUniform1 ) );
	earthView = normalize( ( render.cameraPosition - v_positionWorld ) );
	earthNdl = dot( earthNormal, object.nodeUniform3 );
	earthWarp = vec3<f32>( fbm3D_3( ( ( earthDir * vec3<f32>( 2.1 ) ) + vec3<f32>( 3.1, 1.4, -2.2 ) ) ), fbm3D_3( ( ( earthDir * vec3<f32>( 2.1 ) ) + vec3<f32>( -4.2, 2.7, 1.8 ) ) ), fbm3D_3( ( ( earthDir * vec3<f32>( 2.1 ) ) + vec3<f32>( 1.5, -3.6, 4.1 ) ) ) );
	earthCont = fbm3D_5( ( ( earthDir * vec3<f32>( 2.4 ) ) + ( earthWarp * vec3<f32>( 0.55 ) ) ) );
	earthMtn = ridgedFbm3D_4( ( ( earthDir * vec3<f32>( 8.5 ) ) + ( earthWarp * vec3<f32>( 0.35 ) ) ) );
	earthLat = abs( earthDir.y );
	earthLand = smoothstep( 0.515, 0.54, earthCont );
	nodeVar0 = ( 0.82 + ( ( earthWarp.x - 0.5 ) * 0.08 ) );
	earthIce = smoothstep( nodeVar0, ( nodeVar0 + 0.06 ), earthLat );
	earthCloud = fbm3D_5( ( vec3<f32>( ( earthDir.x * 3.8 ), ( earthDir.y * 5.8 ), ( earthDir.z * 3.8 ) ) + ( earthWarp * vec3<f32>( 1.15 ) ) ) );
	earthCloudMask = smoothstep( 0.49, 0.74, earthCloud );
	nodeVar1 = fbm3D_4( ( ( earthDir * vec3<f32>( 4.5 ) ) + vec3<f32>( -7.1, 3.2, 5.4 ) ) );
	nodeVar2 = ( object.nodeUniform3 + earthView );
	nodeVar3 = mix( vec3<f32>( 1.0, 1.0, 1.0 ), vec3<f32>( 1.18, 0.78, 0.52 ), ( ( smoothstep( -0.14, 0.18, earthNdl ) * ( 1.0 - smoothstep( 0.18, 0.45, earthNdl ) ) ) * 0.5 ) );
	DiffuseColor = vec4<f32>( ( ( mix( ( ( ( mix( mix( mix( vec3<f32>( 0.012, 0.042, 0.145 ), vec3<f32>( 0.025, 0.145, 0.235 ), ( smoothstep( 0.46, 0.52, earthCont ) * ( 1.0 - earthLand ) ) ), mix( mix( mix( vec3<f32>( 0.032, 0.105, 0.035 ), vec3<f32>( 0.075, 0.145, 0.045 ), nodeVar1 ), vec3<f32>( 0.36, 0.26, 0.15 ), smoothstep( 0.38, 0.68, ( ( smoothstep( 0.12, 0.32, earthLat ) * ( 1.0 - smoothstep( 0.42, 0.62, earthLat ) ) ) * ( 1.15 - nodeVar1 ) ) ) ), vec3<f32>( 0.32, 0.3, 0.28 ), smoothstep( 0.38, 0.72, ( smoothstep( 0.54, 0.82, earthCont ) * earthMtn ) ) ), earthLand ), vec3<f32>( 0.76, 0.8, 0.85 ), earthIce ) * vec3<f32>( max( earthNdl, 0.0 ) ) ) + vec3<f32>( ( ( ( ( ( pow( max( dot( earthNormal, ( nodeVar2 / vec3<f32>( max( length( nodeVar2 ), 0.00001 ) ) ) ), 0.0 ), 48.0 ) * smoothstep( 0.0, 0.08, earthNdl ) ) * ( 1.0 - earthLand ) ) * ( 1.0 - earthIce ) ) * ( 1.0 - ( earthCloudMask * 0.85 ) ) ) * 0.42 ) ) ) * nodeVar3 ), ( ( vec3<f32>( 0.78, 0.81, 0.85 ) * vec3<f32>( smoothstep( -0.08, 0.85, earthNdl ) ) ) * nodeVar3 ), ( earthCloudMask * 0.92 ) ) + ( ( ( vec3<f32>( 0.16, 0.38, 0.82 ) * vec3<f32>( pow( ( 1.0 - clamp( dot( earthNormal, earthView ), 0.0, 1.0 ) ), 3.0 ) ) ) * vec3<f32>( smoothstep( -0.15, 0.45, earthNdl ) ) ) * vec3<f32>( 0.55 ) ) ) * vec3<f32>( object.nodeUniform4 ) ), 1.0 );
	DiffuseColor.w = ( DiffuseColor.w * object.nodeUniform5 );
	DiffuseColor.w = 1.0;
	nodeVar4 = max( vec4<f32>( DiffuseColor.xyz, DiffuseColor.w ), vec4<f32>( 0.0 ) );
	Output = nodeVar4;

	// result

	output.color = nodeVar4;

	return output;

}

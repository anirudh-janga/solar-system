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
	nodeUniform1 : vec3<f32>,
	nodeUniform3 : mat4x4<f32>,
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
var<private> marsDir : vec3<f32>;
var<private> normalLocal : vec3<f32>;
var<private> marsGeomNormal : vec3<f32>;
var<private> nodeVar0 : f32;
var<private> nodeVar1 : f32;
var<private> nodeVar2 : f32;
var<private> marsIce : f32;
var<private> nodeVar3 : f32;
var<private> nodeVar4 : f32;
var<private> nodeVar5 : f32;
var<private> nodeVar6 : vec3<f32>;
var<private> nodeVar7 : vec3<f32>;
var<private> nodeVar8 : vec3<f32>;
var<private> nodeVar9 : f32;
var<private> nodeVar10 : f32;
var<private> nodeVar11 : vec3<f32>;
var<private> nodeVar12 : vec3<f32>;
var<private> nodeVar13 : vec3<f32>;
var<private> nodeVar14 : f32;
var<private> nodeVar15 : f32;
var<private> nodeVar16 : f32;
var<private> nodeVar17 : f32;
var<private> nodeVar18 : f32;
var<private> nodeVar19 : vec3<f32>;
var<private> nodeVar20 : f32;
var<private> nodeVar21 : f32;
var<private> nodeVar22 : f32;
var<private> nodeVar23 : f32;
var<private> nodeVar24 : f32;
var<private> nodeVar25 : f32;
var<private> nodeVar26 : f32;
var<private> nodeVar27 : f32;
var<private> nodeVar28 : f32;
var<private> nodeVar29 : f32;
var<private> nodeVar30 : f32;
var<private> nodeVar31 : f32;
var<private> nodeVar32 : f32;
var<private> nodeVar33 : f32;
var<private> nodeVar34 : f32;
var<private> nodeVar35 : f32;
var<private> nodeVar36 : f32;
var<private> nodeVar37 : f32;
var<private> nodeVar38 : f32;
var<private> nodeVar39 : f32;
var<private> nodeVar40 : f32;
var<private> nodeVar41 : f32;
var<private> nodeVar42 : f32;
var<private> nodeVar43 : f32;
var<private> nodeVar44 : f32;
var<private> nodeVar45 : f32;
var<private> nodeVar46 : f32;
var<private> nodeVar47 : f32;
var<private> nodeVar48 : f32;
var<private> nodeVar49 : f32;
var<private> nodeVar50 : f32;
var<private> nodeVar51 : f32;
var<private> nodeVar52 : vec3<f32>;
var<private> nodeVar53 : f32;
var<private> Output : vec4<f32>;
var<private> nodeVar54 : vec4<f32>;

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

fn fbm3D_4 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;

	nodeVar0 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );
	nodeVar1 = ( ( vec3<f32>( ( ( nodeVar0.y * 0.8 ) + ( nodeVar0.z * 0.6 ) ), ( ( ( nodeVar0.x * -0.8 ) + ( nodeVar0.y * 0.36 ) ) - ( nodeVar0.z * 0.48 ) ), ( ( ( nodeVar0.x * -0.6 ) - ( nodeVar0.y * 0.48 ) ) + ( nodeVar0.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );

	return ( ( ( ( ( 0.0 + ( gradNoise3D( pIn ) * 0.5 ) ) + ( gradNoise3D( nodeVar0 ) * 0.25 ) ) + ( gradNoise3D( nodeVar1 ) * 0.125 ) ) + ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar1.y * 0.8 ) + ( nodeVar1.z * 0.6 ) ), ( ( ( nodeVar1.x * -0.8 ) + ( nodeVar1.y * 0.36 ) ) - ( nodeVar1.z * 0.48 ) ), ( ( ( nodeVar1.x * -0.6 ) - ( nodeVar1.y * 0.48 ) ) + ( nodeVar1.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) ) ) * 0.0625 ) ) / 0.9375 );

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

fn fbm3D_3 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;

	nodeVar0 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );

	return ( ( ( ( 0.0 + ( gradNoise3D( pIn ) * 0.5 ) ) + ( gradNoise3D( nodeVar0 ) * 0.25 ) ) + ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar0.y * 0.8 ) + ( nodeVar0.z * 0.6 ) ), ( ( ( nodeVar0.x * -0.8 ) + ( nodeVar0.y * 0.36 ) ) - ( nodeVar0.z * 0.48 ) ), ( ( ( nodeVar0.x * -0.6 ) - ( nodeVar0.y * 0.48 ) ) + ( nodeVar0.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) ) ) * 0.125 ) ) / 0.875 );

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



@fragment
fn main( @location( 0 ) positionLocal : vec3<f32>,
	@location( 1 ) v_positionWorld : vec3<f32>,
	@location( 2 ) nodeVarying5 : vec3<f32> ) -> OutputStruct {

	// flow
	// code

	marsDir = normalize( positionLocal );
	normalLocal = nodeVarying5;
	marsGeomNormal = normalize( normalLocal );
	nodeVar0 = fbm3D_4( ( ( marsDir * vec3<f32>( 3.4 ) ) + vec3<f32>( 2.1, -1.5, 3.7 ) ) );
	nodeVar1 = ridgedFbm3D_3( ( marsDir * vec3<f32>( 10.5 ) ) );
	nodeVar2 = ( ( 0.968 + ( ( nodeVar0 - 0.5 ) * 0.025 ) ) - ( nodeVar1 * 0.012 ) );
	marsIce = smoothstep( nodeVar2, ( nodeVar2 + 0.014 ), abs( marsDir.z ) );
	nodeVar3 = fbm3D_4( ( ( marsDir * vec3<f32>( 8.8 ) ) + vec3<f32>( -2.7, 3.1, -1.4 ) ) );
	nodeVar4 = fbm3D_3( ( marsDir * vec3<f32>( 20.0 ) ) );
	nodeVar5 = ( ( nodeVar0 - 0.5 ) + ( ( nodeVar3 - 0.5 ) * 0.55 ) );
	nodeVar6 = normalize( cross( mix( vec3<f32>( 0.0, 0.0, 1.0 ), vec3<f32>( 0.0, 1.0, 0.0 ), step( 0.9, abs( marsGeomNormal.z ) ) ), marsGeomNormal ) );
	nodeVar7 = normalize( ( marsDir + ( nodeVar6 * vec3<f32>( 0.0035 ) ) ) );
	nodeVar8 = vec3<f32>( ( nodeVar0 - 0.5 ), ( nodeVar3 - 0.5 ), ( nodeVar4 - 0.5 ) );
	nodeVar9 = ( 1.0 - smoothstep( -0.08, 0.32, ( marsDir.z + ( ( nodeVar0 - 0.5 ) * 0.24 ) ) ) );
	nodeVar10 = ( ( ( craterField3D( ( ( marsDir + ( nodeVar8 * vec3<f32>( 0.016 ) ) ) * vec3<f32>( 8.5 ) ) ) * mix( 0.18, 0.5, nodeVar9 ) ) + ( ridgedFbm3D_3( ( marsDir * vec3<f32>( 11.0 ) ) ) * 0.22 ) ) + ( fbm3D_3( ( marsDir * vec3<f32>( 24.0 ) ) ) * 0.22 ) );
	nodeVar11 = normalize( cross( marsGeomNormal, nodeVar6 ) );
	nodeVar12 = normalize( ( marsDir + ( nodeVar11 * vec3<f32>( 0.0035 ) ) ) );
	nodeVar13 = normalize( ( object.nodeUniform0 * normalize( ( ( marsGeomNormal - ( nodeVar6 * vec3<f32>( clamp( ( ( ( ( ( ( craterField3D( ( ( nodeVar7 + ( nodeVar8 * vec3<f32>( 0.016 ) ) ) * vec3<f32>( 8.5 ) ) ) * mix( 0.18, 0.5, nodeVar9 ) ) + ( ridgedFbm3D_3( ( nodeVar7 * vec3<f32>( 11.0 ) ) ) * 0.22 ) ) + ( fbm3D_3( ( nodeVar7 * vec3<f32>( 24.0 ) ) ) * 0.22 ) ) - nodeVar10 ) / 0.0035 ) * 0.0055 ), -0.85, 0.85 ) ) ) ) - ( nodeVar11 * vec3<f32>( clamp( ( ( ( ( ( ( craterField3D( ( ( nodeVar12 + ( nodeVar8 * vec3<f32>( 0.016 ) ) ) * vec3<f32>( 8.5 ) ) ) * mix( 0.18, 0.5, nodeVar9 ) ) + ( ridgedFbm3D_3( ( nodeVar12 * vec3<f32>( 11.0 ) ) ) * 0.22 ) ) + ( fbm3D_3( ( nodeVar12 * vec3<f32>( 24.0 ) ) ) * 0.22 ) ) - nodeVar10 ) / 0.0035 ) * 0.0055 ), -0.85, 0.85 ) ) ) ) ) ) );
	nodeVar14 = dot( nodeVar13, object.nodeUniform1 );
	nodeVar15 = clamp( nodeVar14, 0.000001, 1.0 );
	nodeVar16 = sqrt( max( ( 1.0 - ( nodeVar15 * nodeVar15 ) ), 0.0 ) );
	nodeVar17 = max( ( nodeVar16 / nodeVar15 ), 0.000001 );
	nodeVar18 = exp( ( -5331375.887975367 / ( nodeVar17 * nodeVar17 ) ) );
	nodeVar19 = normalize( ( render.cameraPosition - v_positionWorld ) );
	nodeVar20 = clamp( dot( object.nodeUniform1, nodeVar19 ), -1.0, 1.0 );
	nodeVar21 = dot( nodeVar13, nodeVar19 );
	nodeVar22 = clamp( nodeVar21, 0.000001, 1.0 );
	nodeVar23 = sqrt( max( ( 1.0 - ( nodeVar22 * nodeVar22 ) ), 0.0 ) );
	nodeVar24 = ( nodeVar16 * nodeVar23 );
	nodeVar25 = mix( 1.0, clamp( ( ( nodeVar20 - ( nodeVar15 * nodeVar22 ) ) / max( nodeVar24, 0.000001 ) ), -1.0, 1.0 ), step( 0.000001, nodeVar24 ) );
	nodeVar26 = acos( nodeVar25 );
	nodeVar27 = sin( ( nodeVar26 / 2.0 ) );
	nodeVar28 = ( nodeVar27 * nodeVar27 );
	nodeVar29 = max( ( nodeVar23 / nodeVar22 ), 0.000001 );
	nodeVar30 = exp( ( -5331375.887975367 / ( nodeVar29 * nodeVar29 ) ) );
	nodeVar31 = exp( ( -2605.4018132368337 / nodeVar17 ) );
	nodeVar32 = ( nodeVar26 / 3.141592653589793 );
	nodeVar33 = exp( ( -2605.4018132368337 / nodeVar29 ) );
	nodeVar34 = ( ( 2.0 - nodeVar31 ) - ( nodeVar32 * nodeVar33 ) );
	nodeVar35 = ( ( 2.0 - nodeVar33 ) - ( nodeVar32 * nodeVar31 ) );
	nodeVar36 = step( nodeVar22, nodeVar15 );
	nodeVar37 = mix( ( ( nodeVar15 + ( ( nodeVar16 * 0.00024434610014210196 ) * ( ( nodeVar18 - ( nodeVar28 * nodeVar30 ) ) / nodeVar34 ) ) ) * 0.9999999062155923 ), ( ( nodeVar15 + ( ( nodeVar16 * 0.00024434610014210196 ) * ( ( ( nodeVar25 * nodeVar30 ) + ( nodeVar28 * nodeVar18 ) ) / nodeVar35 ) ) ) * 0.9999999062155923 ), nodeVar36 );
	nodeVar38 = ( ( nodeVar22 + ( ( nodeVar23 * 0.00024434610014210196 ) * ( ( ( nodeVar25 * nodeVar18 ) + ( nodeVar28 * nodeVar30 ) ) / nodeVar34 ) ) ) * 0.9999999062155923 );
	nodeVar39 = ( ( nodeVar22 + ( ( nodeVar23 * 0.00024434610014210196 ) * ( ( nodeVar30 - ( nodeVar28 * nodeVar18 ) ) / nodeVar35 ) ) ) * 0.9999999062155923 );
	nodeVar40 = mix( nodeVar38, nodeVar39, nodeVar36 );
	nodeVar41 = ( 0.01 * 0.01 );
	nodeVar42 = ( 1.0 - nodeVar41 );
	nodeVar43 = max( nodeVar37, 0.000001 );
	nodeVar44 = sqrt( ( 1.0 - 0.49982 ) );
	nodeVar45 = ( ( 1.0 - nodeVar44 ) / ( 1.0 + nodeVar44 ) );
	nodeVar46 = max( nodeVar40, 0.000001 );
	nodeVar47 = sqrt( ( 1.0 - 0.49982 ) );
	nodeVar48 = ( ( 1.0 - nodeVar47 ) / ( 1.0 + nodeVar47 ) );
	nodeVar49 = ( ( nodeVar22 + ( ( nodeVar23 * 0.00024434610014210196 ) * ( nodeVar30 / ( 2.0 - nodeVar33 ) ) ) ) * 0.9999999062155923 );
	nodeVar50 = ( ( nodeVar15 + ( ( nodeVar16 * 0.00024434610014210196 ) * ( nodeVar18 / ( 2.0 - nodeVar31 ) ) ) ) * 0.9999999062155923 );
	nodeVar51 = exp( ( tan( ( min( nodeVar26, 3.141591653589793 ) / 2.0 ) ) * -2.0 ) );
	nodeVar52 = normalize( v_positionWorld );
	nodeVar53 = dot( nodeVar52, object.nodeUniform1 );
	DiffuseColor = vec4<f32>( ( ( ( mix( ( mix( mix( vec3<f32>( 0.29, 0.135, 0.068 ), vec3<f32>( 0.45, 0.225, 0.11 ), smoothstep( 0.28, 0.74, ( ( ( nodeVar0 * 0.5 ) + ( nodeVar3 * 0.32 ) ) + ( nodeVar4 * 0.18 ) ) ) ), vec3<f32>( 0.1, 0.064, 0.048 ), ( clamp( max( max( max( max( max( 0.0, ( smoothstep( 0.962153169523981, 0.9949239801519115, ( dot( marsDir, vec3<f32>( 0.3841183627918508, 0.9093355206898915, 0.15988118769183485 ) ) + ( nodeVar5 * 0.085 ) ) ) * 0.85 ) ), ( smoothstep( 0.8856055958565062, 0.9844818225600774, ( dot( marsDir, vec3<f32>( 0.6041286413046758, -0.22876330025824199, 0.7633452280654696 ) ) + ( nodeVar5 * 0.085 ) ) ) * 0.72 ) ), ( smoothstep( 0.9681658508435709, 0.9957341563585049, ( dot( marsDir, vec3<f32>( 0.9984984295302094, -0.05477589650487711, -0.0006981316440875792 ) ) + ( nodeVar5 * 0.085 ) ) ) * 0.65 ) ), ( smoothstep( 0.9060254083190038, 0.9872909316783917, ( dot( marsDir, vec3<f32>( -0.711296946223047, 0.4496632633693446, -0.540240320477655 ) ) + ( nodeVar5 * 0.085 ) ) ) * 0.55 ) ), ( smoothstep( 0.9330487113337409, 0.9909819070240729, ( dot( marsDir, vec3<f32>( -0.6947080968993615, -0.33583501573055163, -0.636078220277764 ) ) + ( nodeVar5 * 0.085 ) ) ) * 0.5 ) ), 0.0, 1.0 ) * mix( 0.62, 1.0, nodeVar1 ) ) ) * vec3<f32>( mix( 0.86, 1.12, nodeVar1 ) ) ), vec3<f32>( 0.56, 0.54, 0.52 ), marsIce ) * vec3<f32>( ( ( ( ( ( ( ( ( 0.49982 / 4.0 ) * ( nodeVar37 / ( nodeVar37 + nodeVar40 ) ) ) * ( ( ( ( ( ( 1.0 + 1.0 ) / 2.0 ) * ( nodeVar42 / pow( ( ( 1.0 - ( ( 0.01 * 2.0 ) * nodeVar20 ) ) + nodeVar41 ), 1.5 ) ) ) + ( ( ( 1.0 - 1.0 ) / 2.0 ) * ( nodeVar42 / pow( ( ( 1.0 + ( ( 0.01 * 2.0 ) * nodeVar20 ) ) + nodeVar41 ), 1.5 ) ) ) ) * ( 1.0 + ( 1.13406 / ( 1.0 + ( ( sqrt( max( ( 1.0 - ( nodeVar20 * nodeVar20 ) ), 0.0 ) ) / max( ( 1.0 + nodeVar20 ), 0.000001 ) ) / max( 0.13523, 0.000001 ) ) ) ) ) ) + ( ( ( 1.0 / ( 1.0 - ( ( 0.49982 * nodeVar43 ) * ( nodeVar45 + ( ( ( 1.0 - ( ( nodeVar45 * 2.0 ) * nodeVar43 ) ) / 2.0 ) * log( ( ( 1.0 + nodeVar43 ) / nodeVar43 ) ) ) ) ) ) ) * ( 1.0 / ( 1.0 - ( ( 0.49982 * nodeVar46 ) * ( nodeVar48 + ( ( ( 1.0 - ( ( nodeVar48 * 2.0 ) * nodeVar46 ) ) / 2.0 ) * log( ( ( 1.0 + nodeVar46 ) / nodeVar46 ) ) ) ) ) ) ) ) - 1.0 ) ) ) * mix( ( ( ( nodeVar38 / nodeVar49 ) * ( nodeVar15 / nodeVar50 ) ) * ( 0.9999999062155923 / ( ( 1.0 - nodeVar51 ) + ( ( nodeVar51 * 0.9999999062155923 ) * ( nodeVar22 / nodeVar49 ) ) ) ) ), ( ( ( nodeVar39 / nodeVar49 ) * ( nodeVar15 / nodeVar50 ) ) * ( 0.9999999062155923 / ( ( 1.0 - nodeVar51 ) + ( ( nodeVar51 * 0.9999999062155923 ) * ( nodeVar15 / nodeVar50 ) ) ) ) ), nodeVar36 ) ) / 0.1313091952364521 ) * step( 0.000001, nodeVar14 ) ) * step( 0.000001, nodeVar21 ) ) * smoothstep( -0.04, 0.03, dot( nodeVar52, object.nodeUniform1 ) ) ) ) ) + ( ( ( ( vec3<f32>( 0.34, 0.19, 0.11 ) * vec3<f32>( smoothstep( -0.05, 0.55, nodeVar53 ) ) ) + ( vec3<f32>( 0.11, 0.15, 0.24 ) * vec3<f32>( ( smoothstep( -0.18, 0.05, nodeVar53 ) * ( 1.0 - smoothstep( 0.05, 0.28, nodeVar53 ) ) ) ) ) ) * vec3<f32>( pow( ( 1.0 - clamp( dot( nodeVar52, nodeVar19 ), 0.0, 1.0 ) ), 3.2 ) ) ) * vec3<f32>( 0.36 ) ) ) * vec3<f32>( object.nodeUniform4 ) ), 1.0 );
	DiffuseColor.w = ( DiffuseColor.w * object.nodeUniform5 );
	DiffuseColor.w = 1.0;
	nodeVar54 = max( vec4<f32>( DiffuseColor.xyz, DiffuseColor.w ), vec4<f32>( 0.0 ) );
	Output = nodeVar54;

	// result

	output.color = nodeVar54;

	return output;

}
